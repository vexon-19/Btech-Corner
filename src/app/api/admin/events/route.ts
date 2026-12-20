import { NextResponse } from 'next/server';
import { isSuperAdminRole } from '@/lib/events-rbac';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { supabaseRestRequest } from '@/lib/supabase/rest';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guard = await requireAdminApiContext();
  if (!guard.ok) return guard.response;

  const [eventsRes, oppsRes] = await Promise.all([
    supabaseRestRequest<Record<string, unknown>[]>(
      '/campus_events?order=created_at.desc&limit=150&select=id,title,event_type,organizer_name,visibility,college_id,branch_id,state_name,city_name,start_date,status,moderation_status,is_featured,created_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205', '42703', 'PGRST204'] },
    ),
    supabaseRestRequest<Record<string, unknown>[]>(
      '/opportunities?order=created_at.desc&limit=150&select=id,title,opportunity_type,organization_name,work_mode,deadline,moderation_status,is_featured,created_at',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
  ]);

  return NextResponse.json({
    events: eventsRes.data ?? [],
    opportunities: oppsRes.data ?? [],
    schemaMissing:
      Boolean(eventsRes.error && (eventsRes.code === '42P01' || eventsRes.code === 'PGRST205')) ||
      Boolean(oppsRes.error && (oppsRes.code === '42P01' || oppsRes.code === 'PGRST205')),
  });
}

export async function PATCH(request: Request) {
  const guard = await requireAdminApiContext();
  if (!guard.ok) return guard.response;

  let body: {
    entity?: 'event' | 'opportunity';
    id?: string;
    moderationStatus?: 'approved' | 'rejected' | 'pending_review';
    status?: 'draft' | 'published' | 'cancelled' | 'archived';
    isFeatured?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (!body.id || (body.entity !== 'event' && body.entity !== 'opportunity')) {
    return NextResponse.json({ error: 'Entity and ID required.' }, { status: 400 });
  }

  if (body.entity === 'event') {
    // Ordinary admins do NOT automatically inherit Super Admin event permissions.
    if (!isSuperAdminRole(guard.ctx.profile.role)) {
      return NextResponse.json(
        { error: 'Only Super Admin may manage events from the Admin Control Center.' },
        { status: 403 },
      );
    }
    const patch: Record<string, unknown> = { reviewed_by: guard.ctx.userId };
    if (body.status) {
      patch.status = body.status;
    } else if (body.moderationStatus) {
      patch.status =
        body.moderationStatus === 'approved'
          ? 'published'
          : body.moderationStatus === 'rejected'
            ? 'archived'
            : 'draft';
    }
    if (typeof body.isFeatured === 'boolean') patch.is_featured = body.isFeatured;

    const updateRes = await supabaseRestRequest<{ id: string }[]>(
      `/campus_events?id=eq.${encodeURIComponent(body.id)}&select=id`,
      {
        method: 'PATCH',
        accessToken: guard.ctx.accessToken,
        prefer: 'return=representation',
        body: patch,
      },
    );
    if (updateRes.error) {
      return NextResponse.json({ error: updateRes.error }, { status: updateRes.status || 400 });
    }
    if (!updateRes.data?.length) {
      return NextResponse.json({ error: 'Event not found or access denied.' }, { status: 404 });
    }
    await recordAdminAuditLog({
      actorId: guard.ctx.userId,
      action: `event.${String(patch.status ?? 'updated')}`,
      targetTable: 'campus_events',
      targetId: body.id,
      reason: 'Updated campus event from Admin Control Center',
      newValue: patch,
    });
    return NextResponse.json({ success: true });
  }

  const patch: Record<string, unknown> = { reviewed_by: guard.ctx.userId };
  if (body.moderationStatus) patch.moderation_status = body.moderationStatus;
  if (typeof body.isFeatured === 'boolean') patch.is_featured = body.isFeatured;

  const oppUpdate = await supabaseRestRequest<{ id: string }[]>(
    `/opportunities?id=eq.${encodeURIComponent(body.id)}&select=id`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      body: patch,
    },
  );
  if (oppUpdate.error) {
    return NextResponse.json({ error: oppUpdate.error }, { status: 500 });
  }
  if (!oppUpdate.data?.length) {
    return NextResponse.json({ error: 'Opportunity not found.' }, { status: 404 });
  }
  await recordAdminAuditLog({
    actorId: guard.ctx.userId,
    action: `opportunity.${body.moderationStatus ?? 'updated'}`,
    targetTable: 'opportunities',
    targetId: body.id,
    reason: 'Moderated opportunity from Admin Control Center',
    newValue: patch,
  });

  return NextResponse.json({ success: true });
}
