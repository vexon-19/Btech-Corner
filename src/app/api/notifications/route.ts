import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { notificationPreferencesSchema } from '@/lib/validations/auth';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
};

const notificationPatchSchema = z.union([
  z.object({ markAllRead: z.literal(true) }),
  z.object({ action: z.literal('clear_all') }),
  z.object({ action: z.literal('dismiss'), id: z.string().uuid() }),
  z.object({ action: z.literal('restore'), ids: z.array(z.string().uuid()).min(1).max(100) }),
  z.object({ id: z.string().uuid() }),
]);

export async function GET() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  // Strictly scoped by authenticated user's JWT (RLS: auth.uid() = user_id) + active (non-dismissed) rows
  const res = await supabaseRestRequest<
    {
      id: string;
      title: string;
      body: string;
      link_href: string | null;
      is_read: boolean;
      created_at: string;
    }[]
  >(
    `/notifications?user_id=eq.${encodeURIComponent(ctx.userId)}&dismissed_at=is.null&order=created_at.desc&limit=50&select=id,title,body,link_href,is_read,created_at`,
    {
      accessToken: ctx.accessToken,
      expectedErrorCodes: ['42P01', 'PGRST205', '42703', 'PGRST204'],
    },
  );

  if (res.error) {
    return NextResponse.json(
      { error: 'Could not load notifications right now.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  const items = (res.data ?? []).map((n) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    linkHref: n.link_href,
    isRead: Boolean(n.is_read),
    createdAt: n.created_at,
  }));

  return NextResponse.json(
    {
      notifications: items,
      unreadCount: items.filter((i) => !i.isRead).length,
      preferences: ctx.preferences.notifications ?? {
        follows: true,
        engagement: true,
        teams: true,
        college: true,
        events: true,
      },
    },
    { headers: NO_STORE_HEADERS },
  );
}

export async function PATCH(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid request.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = notificationPatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid notification action.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const payload = parsed.data;
  const userEnc = encodeURIComponent(ctx.userId);

  // 1. Mark all active unread notifications as read
  if ('markAllRead' in payload) {
    const res = await supabaseRestRequest<{ id: string }[]>(
      `/notifications?user_id=eq.${userEnc}&dismissed_at=is.null&is_read=eq.false&select=id`,
      {
        method: 'PATCH',
        accessToken: ctx.accessToken,
        prefer: 'return=representation',
        body: { is_read: true },
      },
    );
    if (res.error) {
      return NextResponse.json(
        { error: 'Could not mark notifications as read.' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }
    return NextResponse.json(
      { success: true, updatedCount: res.data?.length ?? 0 },
      { headers: NO_STORE_HEADERS },
    );
  }

  // 2. Soft-clear ALL active notifications for the current user only
  if ('action' in payload && payload.action === 'clear_all') {
    const nowIso = new Date().toISOString();
    const res = await supabaseRestRequest<{ id: string }[]>(
      `/notifications?user_id=eq.${userEnc}&dismissed_at=is.null&select=id`,
      {
        method: 'PATCH',
        accessToken: ctx.accessToken,
        prefer: 'return=representation',
        body: { dismissed_at: nowIso },
      },
    );
    if (res.error) {
      return NextResponse.json(
        { error: 'Could not clear notifications right now.' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }
    const dismissedIds = (res.data ?? []).map((r) => r.id);
    return NextResponse.json(
      {
        success: true,
        clearedCount: dismissedIds.length,
        dismissedIds,
      },
      { headers: NO_STORE_HEADERS },
    );
  }

  // 3. Soft-dismiss a single notification (idempotent; owner-only via JWT RLS)
  if ('action' in payload && payload.action === 'dismiss') {
    const idEnc = encodeURIComponent(payload.id);
    const res = await supabaseRestRequest<{ id: string }[]>(
      `/notifications?id=eq.${idEnc}&user_id=eq.${userEnc}&dismissed_at=is.null&select=id`,
      {
        method: 'PATCH',
        accessToken: ctx.accessToken,
        prefer: 'return=representation',
        body: { dismissed_at: new Date().toISOString() },
      },
    );
    if (res.error) {
      return NextResponse.json(
        { error: 'Could not dismiss notification right now.' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }
    return NextResponse.json(
      {
        success: true,
        dismissedIds: (res.data ?? []).map((r) => r.id),
      },
      { headers: NO_STORE_HEADERS },
    );
  }

  // 4. Restore previously soft-dismissed notification IDs (Undo — owner-only via JWT RLS)
  if ('action' in payload && payload.action === 'restore') {
    const idsList = payload.ids.map((id) => encodeURIComponent(id)).join(',');
    const res = await supabaseRestRequest<{ id: string }[]>(
      `/notifications?id=in.(${idsList})&user_id=eq.${userEnc}&select=id`,
      {
        method: 'PATCH',
        accessToken: ctx.accessToken,
        prefer: 'return=representation',
        body: { dismissed_at: null },
      },
    );
    if (res.error) {
      return NextResponse.json(
        { error: 'Could not restore notification(s).' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }
    return NextResponse.json(
      {
        success: true,
        restoredCount: res.data?.length ?? 0,
      },
      { headers: NO_STORE_HEADERS },
    );
  }

  // 5. Mark a single notification read
  const idEnc = encodeURIComponent(payload.id);
  const res = await supabaseRestRequest<{ id: string }[]>(
    `/notifications?id=eq.${idEnc}&user_id=eq.${userEnc}&dismissed_at=is.null&select=id`,
    {
      method: 'PATCH',
      accessToken: ctx.accessToken,
      prefer: 'return=representation',
      body: { is_read: true },
    },
  );
  if (res.error) {
    return NextResponse.json(
      { error: 'Could not update notification.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { success: true, updated: Boolean(res.data?.length) },
    { headers: NO_STORE_HEADERS },
  );
}

export async function PUT(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid request payload.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = notificationPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid notification preferences.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const d = parsed.data;
  const res = await supabaseRestRequest(
    `/user_preferences?user_id=eq.${encodeURIComponent(ctx.userId)}`,
    {
      method: 'PATCH',
      useServiceRole: true,
      expectedErrorCodes: ['42703', 'PGRST204'],
      body: {
        notify_follows: d.follows,
        notify_engagement: d.engagement,
        notify_teams: d.teams,
        notify_college: d.college,
        notify_events: d.events,
      },
    },
  );

  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    return NextResponse.json(
      { error: 'Notification preference columns require migration 0014_all_india_network.sql.' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
  if (res.error) {
    return NextResponse.json(
      { error: 'Could not save preferences.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json({ success: true, preferences: d }, { headers: NO_STORE_HEADERS });
}
