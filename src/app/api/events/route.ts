import { NextResponse } from 'next/server';
import {
  getVisibleEventsForViewer,
  type EventTimeframeFilter,
} from '@/lib/events-opportunities';
import {
  createCampusEventSchema,
  getEventPermissions,
  parseEventPosterScope,
} from '@/lib/events-rbac';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Sign in to view campus and national events.', code: 'AUTH_REQUIRED' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  const { searchParams } = new URL(request.url);
  const perms = await getEventPermissions(ctx);

  const rawTimeframe = searchParams.get('timeframe');
  const timeframe: EventTimeframeFilter =
    rawTimeframe === 'upcoming' ||
    rawTimeframe === 'past' ||
    rawTimeframe === 'draft' ||
    rawTimeframe === 'cancelled' ||
    rawTimeframe === 'archived' ||
    rawTimeframe === 'all'
      ? rawTimeframe
      : 'all';

  const rawScope = searchParams.get('scope');
  const scope: 'all' | 'college' | 'india' =
    rawScope === 'college' || rawScope === 'india' ? rawScope : 'all';

  const data = await getVisibleEventsForViewer(ctx, perms, {
    state: searchParams.get('state') ?? undefined,
    city: searchParams.get('city') ?? undefined,
    type: searchParams.get('type') ?? undefined,
    collegeId: searchParams.get('collegeId') ?? undefined,
    scope,
    timeframe,
    q: searchParams.get('q') ?? undefined,
  });

  return NextResponse.json(
    {
      ...data,
      permissions: {
        canCreate: perms.canCreate,
        isSuperAdmin: perms.isSuperAdmin,
        isCollegeRep: perms.isCollegeRep,
        repCollegeId: perms.repCollegeId,
        repBranchId: perms.repBranchId,
      },
    },
    { status: data.error ? 500 : 200, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json({ error: 'Suspended accounts cannot create events.' }, { status: 403 });
  }

  // Strictly check server-verified authority: Super Admin or active College Representative only
  const perms = await getEventPermissions(ctx);
  if (!perms.canCreate) {
    return NextResponse.json(
      {
        error:
          'Only Super Admin or authorized College Representatives can create official events.',
      },
      { status: 403 },
    );
  }

  const limit = checkRateLimit(`event-create:${ctx.userId}:${getClientIp(request)}`, 15, 30 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many event requests. Try again later.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = createCampusEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Check event fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const d = parsed.data;
  const startMs = Date.parse(d.startAt);
  const endMs = d.endAt ? Date.parse(d.endAt) : null;
  if (endMs !== null && endMs < startMs) {
    return NextResponse.json(
      { error: 'Event end time cannot be earlier than start time.' },
      { status: 400 },
    );
  }

  // Enforce authorized scope (never trust client-supplied collegeId/branchId/visibility)
  let targetVisibility = d.visibility;
  let targetCollegeId = d.collegeId || null;
  let targetBranchId = d.branchId || null;

  if (!perms.isSuperAdmin) {
    if (targetVisibility === 'india') {
      return NextResponse.json(
        { error: 'Only Super Admin can create All-India events.' },
        { status: 403 },
      );
    }
    if (targetCollegeId && targetCollegeId !== perms.repCollegeId) {
      return NextResponse.json(
        { error: 'You are not authorized to create events for another college.' },
        { status: 403 },
      );
    }
    targetVisibility = 'college';
    targetCollegeId = perms.repCollegeId;

    if (perms.repBranchId) {
      if (targetBranchId && targetBranchId !== perms.repBranchId) {
        return NextResponse.json(
          { error: 'Branch representatives cannot create events for other branches.' },
          { status: 403 },
        );
      }
      targetBranchId = perms.repBranchId;
    }
  } else if (targetVisibility === 'college' && !targetCollegeId) {
    return NextResponse.json(
      { error: 'Select a college for college-scoped events.' },
      { status: 400 },
    );
  } else if (targetVisibility === 'india') {
    targetCollegeId = targetCollegeId || null;
    targetBranchId = null;
  }

  // Verify poster scope matches target event scope (prevents linking another college's poster)
  if (d.posterPath) {
    const posterScope = parseEventPosterScope(d.posterPath);
    if (!posterScope) {
      return NextResponse.json({ error: 'Invalid poster path.' }, { status: 400 });
    }
    if (!perms.isSuperAdmin) {
      if (
        posterScope.visibility !== 'college' ||
        posterScope.collegeId !== targetCollegeId ||
        (perms.repBranchId && posterScope.branchId !== perms.repBranchId)
      ) {
        return NextResponse.json(
          { error: 'Poster upload does not match your authorized college/branch.' },
          { status: 403 },
        );
      }
    }
  }

  const slug = `${d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-${Date.now().toString(36)}`;
  const startIso = new Date(startMs).toISOString();
  const startDateIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date(startMs),
  );
  const endIso = endMs !== null ? new Date(endMs).toISOString() : null;
  const endDateIst =
    endMs !== null
      ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(endMs))
      : null;

  // Insert using authenticated caller JWT so PostgreSQL RLS + trigger independently enforce RBAC
  const insert = await supabaseRestRequest<{ id: string; status: string }[]>('/campus_events', {
    method: 'POST',
    accessToken: ctx.accessToken,
    prefer: 'return=representation',
    expectedErrorCodes: ['42P01', 'PGRST205', '42501'],
    body: {
      title: d.title,
      slug,
      event_type: d.eventType,
      description: d.description,
      organizer_name: d.organizerName,
      visibility: targetVisibility,
      college_id: targetCollegeId,
      branch_id: targetBranchId,
      state_name: d.stateName,
      city_name: d.cityName,
      mode: d.mode,
      venue: d.venue,
      poster_path: d.posterPath || null,
      registration_url: d.registrationUrl || null,
      start_at: startIso,
      end_at: endIso,
      start_date: startDateIst,
      end_date: endDateIst,
      deadline: d.deadline || null,
      tags: d.tags,
      submitted_by: ctx.userId,
      status: d.status,
    },
  });

  if (insert.error) {
    if (insert.status === 403 || insert.code === '42501') {
      return NextResponse.json(
        { error: 'Permission denied by database policy for this college or branch.' },
        { status: 403 },
      );
    }
    if (insert.code === '42P01' || insert.code === 'PGRST205') {
      return NextResponse.json(
        { error: 'Events RBAC migration 0016_events_rbac.sql is not applied.' },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: insert.error || 'Unable to create event right now.' },
      { status: insert.status >= 400 && insert.status < 500 ? insert.status : 500 },
    );
  }

  return NextResponse.json(
    {
      success: true,
      id: insert.data?.[0]?.id ?? null,
      status: insert.data?.[0]?.status ?? d.status,
      message: d.status === 'published' ? 'Event published!' : 'Event saved as draft.',
    },
    { status: 201 },
  );
}
