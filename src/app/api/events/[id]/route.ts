import { NextResponse } from 'next/server';
import {
  canActorManageEvent,
  getEventPermissions,
  parseEventPosterScope,
  updateCampusEventSchema,
} from '@/lib/events-rbac';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { removeEventPosterObjects } from '@/lib/supabase/storage';

export const dynamic = 'force-dynamic';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface RawEventLookup {
  id: string;
  college_id: string | null;
  branch_id: string | null;
  visibility: 'college' | 'india';
  poster_path: string | null;
  submitted_by: string | null;
  status: string;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid event ID.' }, { status: 400 });
  }

  const ctx = await getAuthenticatedContext();
  const res = await supabaseRestRequest<Record<string, unknown>[]>(
    `/campus_events?id=eq.${encodeURIComponent(id)}&limit=1&select=id,title,slug,event_type,description,organizer_name,college_id,branch_id,visibility,state_name,city_name,mode,venue,poster_path,registration_url,start_at,end_at,start_date,end_date,deadline,tags,is_featured,status,submitted_by,created_at,updated_at,colleges(short_name),branches(name,short_name)`,
    { accessToken: ctx?.accessToken },
  );

  const row = res.data?.[0];
  if (!row) {
    return NextResponse.json({ error: 'Event not found or access denied.' }, { status: 404 });
  }

  return NextResponse.json({ event: row }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid event ID.' }, { status: 400 });
  }

  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json({ error: 'Suspended accounts cannot manage events.' }, { status: 403 });
  }

  const perms = await getEventPermissions(ctx);
  if (!perms.canCreate) {
    return NextResponse.json(
      { error: 'Only Super Admin or authorized College Representatives can edit events.' },
      { status: 403 },
    );
  }

  // Load current row via caller JWT (strict RLS)
  const existingRes = await supabaseRestRequest<RawEventLookup[]>(
    `/campus_events?id=eq.${encodeURIComponent(id)}&limit=1&select=id,college_id,branch_id,visibility,poster_path,submitted_by,status`,
    { accessToken: ctx.accessToken },
  );
  const existing = existingRes.data?.[0];
  if (!existing) {
    return NextResponse.json({ error: 'Event not found or permission denied.' }, { status: 404 });
  }

  if (
    !canActorManageEvent(perms, {
      collegeId: existing.college_id,
      branchId: existing.branch_id,
      visibility: existing.visibility,
    })
  ) {
    return NextResponse.json(
      { error: 'You are not authorized to modify this event.' },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = updateCampusEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check event fields.' },
      { status: 400 },
    );
  }

  const d = parsed.data;
  const patch: Record<string, unknown> = {};

  if (d.title !== undefined) patch.title = d.title;
  if (d.eventType !== undefined) patch.event_type = d.eventType;
  if (d.description !== undefined) patch.description = d.description;
  if (d.organizerName !== undefined) patch.organizer_name = d.organizerName;
  if (d.stateName !== undefined) patch.state_name = d.stateName;
  if (d.cityName !== undefined) patch.city_name = d.cityName;
  if (d.mode !== undefined) patch.mode = d.mode;
  if (d.venue !== undefined) patch.venue = d.venue;
  if (d.registrationUrl !== undefined) patch.registration_url = d.registrationUrl || null;
  if (d.deadline !== undefined) patch.deadline = d.deadline || null;
  if (d.status !== undefined) patch.status = d.status;
  if (d.tags !== undefined) patch.tags = d.tags;

  if (d.startAt !== undefined) {
    patch.start_at = new Date(d.startAt).toISOString();
  }
  if (d.endAt !== undefined) {
    patch.end_at = d.endAt ? new Date(d.endAt).toISOString() : null;
  }

  // Only Super Admin may mutate college_id, visibility, or is_featured
  if (!perms.isSuperAdmin) {
    if (d.visibility !== undefined && d.visibility !== existing.visibility) {
      return NextResponse.json(
        { error: 'Only Super Admin may change event visibility.' },
        { status: 403 },
      );
    }
    if (d.collegeId !== undefined && d.collegeId !== existing.college_id) {
      return NextResponse.json(
        { error: 'Representatives cannot move an event to another college.' },
        { status: 403 },
      );
    }
    if (d.branchId !== undefined && perms.repBranchId && d.branchId !== perms.repBranchId) {
      return NextResponse.json(
        { error: 'Branch representatives cannot reassign an event to another branch.' },
        { status: 403 },
      );
    }
    if (d.branchId !== undefined && !perms.repBranchId) {
      patch.branch_id = d.branchId || null;
    }
  } else {
    if (d.visibility !== undefined) patch.visibility = d.visibility;
    if (d.collegeId !== undefined) patch.college_id = d.collegeId || null;
    if (d.branchId !== undefined) patch.branch_id = d.branchId || null;
    if (d.isFeatured !== undefined) patch.is_featured = d.isFeatured;
  }

  if (d.posterPath !== undefined) {
    if (d.posterPath) {
      const scope = parseEventPosterScope(d.posterPath);
      if (!scope) {
        return NextResponse.json({ error: 'Invalid poster path.' }, { status: 400 });
      }
      if (
        !perms.isSuperAdmin &&
        (scope.visibility !== 'college' ||
          scope.collegeId !== existing.college_id ||
          (perms.repBranchId && scope.branchId !== perms.repBranchId))
      ) {
        return NextResponse.json(
          { error: 'Poster does not match your authorized scope.' },
          { status: 403 },
        );
      }
    }
    patch.poster_path = d.posterPath || null;
  }

  const updateRes = await supabaseRestRequest<Record<string, unknown>[]>(
    `/campus_events?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      accessToken: ctx.accessToken,
      prefer: 'return=representation',
      expectedErrorCodes: ['42501'],
      body: patch,
    },
  );

  if (updateRes.error) {
    return NextResponse.json(
      { error: updateRes.error || 'Could not update event.' },
      { status: updateRes.status === 403 || updateRes.code === '42501' ? 403 : 400 },
    );
  }

  return NextResponse.json({ success: true, event: updateRes.data?.[0] ?? null });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid event ID.' }, { status: 400 });
  }

  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json({ error: 'Suspended accounts cannot delete events.' }, { status: 403 });
  }

  const perms = await getEventPermissions(ctx);
  if (!perms.canCreate) {
    return NextResponse.json(
      { error: 'Only Super Admin or authorized College Representatives can delete events.' },
      { status: 403 },
    );
  }

  const existingRes = await supabaseRestRequest<RawEventLookup[]>(
    `/campus_events?id=eq.${encodeURIComponent(id)}&limit=1&select=id,college_id,branch_id,visibility,poster_path,submitted_by,status`,
    { accessToken: ctx.accessToken },
  );
  const existing = existingRes.data?.[0];
  if (!existing) {
    return NextResponse.json({ error: 'Event not found or permission denied.' }, { status: 404 });
  }

  if (
    !canActorManageEvent(perms, {
      collegeId: existing.college_id,
      branchId: existing.branch_id,
      visibility: existing.visibility,
    })
  ) {
    return NextResponse.json(
      { error: 'You are not authorized to delete this event.' },
      { status: 403 },
    );
  }

  const delRes = await supabaseRestRequest(`/campus_events?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    accessToken: ctx.accessToken,
    expectedErrorCodes: ['42501'],
  });

  if (delRes.error) {
    return NextResponse.json(
      { error: delRes.error || 'Could not delete event.' },
      { status: delRes.status === 403 || delRes.code === '42501' ? 403 : 500 },
    );
  }

  if (existing.poster_path) {
    await removeEventPosterObjects([existing.poster_path]);
  }

  return NextResponse.json({ success: true });
}
