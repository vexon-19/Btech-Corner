import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { pushTeamNotification, recordTeamActivity, resolveTeamAccess } from '@/lib/teams-mutations';
import { canAssignTargetRole, TEAM_ROLE_LABELS } from '@/lib/teams-rbac';
import type { TeamRole } from '@/types/teams';

const memberActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('approve_request'),
    requestId: z.string().uuid(),
    reviewNote: z.string().trim().max(300).optional().default(''),
    assignedRole: z.enum(['member', 'viewer']).optional().default('member'),
  }),
  z.object({
    action: z.literal('reject_request'),
    requestId: z.string().uuid(),
    reviewNote: z.string().trim().max(300).optional().default(''),
    assignedRole: z.enum(['member', 'viewer']).optional().default('member'),
  }),
  z.object({
    action: z.literal('update_role'),
    userId: z.string().uuid(),
    role: z.enum(['co_leader', 'member', 'viewer']),
  }),
]);

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }

  const parsed = memberActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid membership action.' },
      { status: 400 },
    );
  }

  const payload = parsed.data;

  if (payload.action === 'approve_request' || payload.action === 'reject_request') {
    if (!access.permissions.canManageJoinRequests) {
      return NextResponse.json(
        { error: 'Only Owner or Co-leader can review join requests.' },
        { status: 403 },
      );
    }

    const reqRes = await supabaseRestRequest<
      {
        id: string;
        team_id: string;
        user_id: string;
        requested_via: 'search' | 'invite_code' | 'invite_url';
        skills: string[] | null;
        status: string;
      }[]
    >(
      `/team_join_requests?id=eq.${encodeURIComponent(payload.requestId)}&team_id=eq.${encodeURIComponent(id)}&limit=1`,
      { useServiceRole: true },
    );

    const joinReq = reqRes.data?.[0];
    if (!joinReq) {
      return NextResponse.json({ error: 'Join request not found.' }, { status: 404 });
    }
    if (joinReq.status !== 'pending') {
      return NextResponse.json({ error: 'This join request has already been reviewed.' }, { status: 409 });
    }

    if (payload.action === 'approve_request') {
      if (access.memberCount >= access.team.max_members) {
        return NextResponse.json(
          { error: `Team has reached its ${access.team.max_members}-member capacity limit.` },
          { status: 409 },
        );
      }

      const addRes = await supabaseRestRequest('/team_members', {
        method: 'POST',
        useServiceRole: true,
        prefer: 'return=minimal',
        body: {
          team_id: id,
          user_id: joinReq.user_id,
          role: payload.assignedRole,
          skills: joinReq.skills ?? [],
          joined_via: joinReq.requested_via,
          invited_by: access.ctx.userId,
        },
      });

      if (addRes.error && addRes.code !== '23505') {
        return NextResponse.json({ error: addRes.error }, { status: 400 });
      }
    }

    const nextStatus = payload.action === 'approve_request' ? 'approved' : 'rejected';
    await supabaseRestRequest(`/team_join_requests?id=eq.${encodeURIComponent(joinReq.id)}`, {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        status: nextStatus,
        reviewed_by: access.ctx.userId,
        review_note: payload.reviewNote || null,
        reviewed_at: new Date().toISOString(),
      },
    });

    await Promise.all([
      recordTeamActivity({
        teamId: id,
        actorId: access.ctx.userId,
        eventType: nextStatus === 'approved' ? 'join_request.approved' : 'join_request.rejected',
        summary: `${access.ctx.profile.fullName} ${nextStatus} a join request.`,
      }),
      pushTeamNotification({
        userId: joinReq.user_id,
        title: nextStatus === 'approved' ? `Welcome to ${access.team.name}!` : `Join Request Update: ${access.team.name}`,
        body:
          nextStatus === 'approved'
            ? `Your request to join ${access.team.name} (${access.team.username}) was approved.`
            : `Your request to join ${access.team.name} was declined${payload.reviewNote ? `: ${payload.reviewNote}` : '.'}`,
        linkHref: nextStatus === 'approved' ? `/teams/${id}` : '/teams?section=explore',
      }),
    ]);

    revalidatePath('/teams');
    revalidatePath(`/teams/${id}`);
    return NextResponse.json({ success: true, status: nextStatus });
  }

  // Update member role
  if (!access.permissions.canManageRoles) {
    return NextResponse.json({ error: 'You cannot change member roles.' }, { status: 403 });
  }

  const targetRes = await supabaseRestRequest<{ id: string; role: TeamRole }[]>(
    `/team_members?team_id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(payload.userId)}&limit=1`,
    { useServiceRole: true },
  );
  const target = targetRes.data?.[0];
  if (!target) {
    return NextResponse.json({ error: 'Team member not found.' }, { status: 404 });
  }

  if (
    !canAssignTargetRole({
      actorRole: access.memberRole,
      targetCurrentRole: target.role,
      nextRole: payload.role,
      isPlatformAdmin: access.isPlatformAdmin,
    })
  ) {
    return NextResponse.json(
      { error: 'Your team role does not permit assigning this role change.' },
      { status: 403 },
    );
  }

  const patchRes = await supabaseRestRequest(
    `/team_members?id=eq.${encodeURIComponent(target.id)}`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: { role: payload.role },
    },
  );
  if (patchRes.error) {
    return NextResponse.json({ error: patchRes.error }, { status: 400 });
  }

  await Promise.all([
    recordTeamActivity({
      teamId: id,
      actorId: access.ctx.userId,
      eventType: 'member.role_changed',
      summary: `${access.ctx.profile.fullName} changed a member role to ${TEAM_ROLE_LABELS[payload.role]}.`,
    }),
    pushTeamNotification({
      userId: payload.userId,
      title: `Role Updated in ${access.team.name}`,
      body: `Your role in ${access.team.name} is now ${TEAM_ROLE_LABELS[payload.role]}.`,
      linkHref: `/teams/${id}`,
    }),
  ]);

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  const { searchParams } = new URL(request.url);
  const targetUserId = searchParams.get('userId') || access.ctx.userId;
  const isSelfLeave = targetUserId === access.ctx.userId;

  const targetRes = await supabaseRestRequest<{ id: string; role: TeamRole }[]>(
    `/team_members?team_id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(targetUserId)}&limit=1`,
    { useServiceRole: true },
  );
  const target = targetRes.data?.[0];
  if (!target) {
    return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
  }
  if (target.role === 'owner') {
    return NextResponse.json(
      { error: 'Team owner cannot leave directly. Delete or archive the team in settings.' },
      { status: 400 },
    );
  }

  if (!isSelfLeave) {
    if (!access.permissions.canManageRoles) {
      return NextResponse.json({ error: 'Only leaders can remove team members.' }, { status: 403 });
    }
    if (access.memberRole === 'co_leader' && target.role === 'co_leader' && !access.isPlatformAdmin) {
      return NextResponse.json(
        { error: 'Only the team Owner can remove a Co-leader.' },
        { status: 403 },
      );
    }
  }

  const delRes = await supabaseRestRequest(`/team_members?id=eq.${encodeURIComponent(target.id)}`, {
    method: 'DELETE',
    useServiceRole: true,
    prefer: 'return=minimal',
  });
  if (delRes.error) {
    return NextResponse.json({ error: delRes.error }, { status: 400 });
  }

  await recordTeamActivity({
    teamId: id,
    actorId: access.ctx.userId,
    eventType: isSelfLeave ? 'member.left' : 'member.removed',
    summary: isSelfLeave
      ? `${access.ctx.profile.fullName} left the team.`
      : `${access.ctx.profile.fullName} removed a member from the team.`,
  });

  revalidatePath('/teams');
  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true });
}
