import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { pushTeamNotification } from '@/lib/teams-mutations';

const followSchema = z.object({
  targetUserId: z.string().uuid('Invalid student profile identifier.'),
});

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Please sign in to follow students.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json({ error: 'Suspended accounts cannot follow other users.' }, { status: 403 });
  }

  const ip = getClientIp(request);
  const limit = checkRateLimit(`follow:${ctx.userId}:${ip}`, 40, 5 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many follow requests. Wait ${limit.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = followSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid target student.' }, { status: 400 });
  }

  const { targetUserId } = parsed.data;
  if (targetUserId === ctx.userId) {
    return NextResponse.json({ error: 'You cannot follow your own profile.' }, { status: 400 });
  }

  const existing = await supabaseRestRequest<{ id: string }[]>(
    `/student_follows?follower_id=eq.${encodeURIComponent(ctx.userId)}&following_id=eq.${encodeURIComponent(targetUserId)}&select=id&limit=1`,
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );

  if (existing.error) {
    if (existing.code === '42P01' || existing.code === 'PGRST205') {
      return NextResponse.json(
        { error: 'Following requires migration 0014_all_india_network.sql.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'Unable to update follow status.' }, { status: 500 });
  }

  let following = false;
  if (existing.data?.length) {
    await supabaseRestRequest(
      `/student_follows?id=eq.${encodeURIComponent(existing.data[0].id)}`,
      { method: 'DELETE', useServiceRole: true },
    );
    following = false;
  } else {
    const insert = await supabaseRestRequest('/student_follows', {
      method: 'POST',
      useServiceRole: true,
      body: { follower_id: ctx.userId, following_id: targetUserId },
    });
    if (insert.error) {
      return NextResponse.json({ error: 'Could not follow student.' }, { status: 500 });
    }
    following = true;

    const targetPrefs = await supabaseRestRequest<{ notify_follows?: boolean }[]>(
      `/user_preferences?user_id=eq.${encodeURIComponent(targetUserId)}&select=notify_follows&limit=1`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    );
    if (targetPrefs.data?.[0]?.notify_follows !== false) {
      const linkHref = ctx.profile.username ? `/@${ctx.profile.username}` : '/community';
      await pushTeamNotification({
        userId: targetUserId,
        title: `${ctx.profile.fullName} started following you`,
        body: ctx.profile.username
          ? `View @${ctx.profile.username} on BTech Corner.`
          : 'Connect and explore projects together.',
        linkHref,
      });
    }
  }

  const targetRes = await supabaseRestRequest<{ followers_count?: number }[]>(
    `/profiles?id=eq.${encodeURIComponent(targetUserId)}&select=followers_count&limit=1`,
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );

  return NextResponse.json({
    success: true,
    following,
    followersCount: targetRes.data?.[0]?.followers_count ?? (following ? 1 : 0),
  });
}
