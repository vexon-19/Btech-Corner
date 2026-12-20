import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { lookupTeamForJoin } from '@/lib/teams';
import {
  isTeamsSchemaMissing,
  pushTeamNotification,
  recordTeamActivity,
} from '@/lib/teams-mutations';
import { joinTeamSchema } from '@/lib/validations/teams';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ctx = await getAuthenticatedContext();
  const lookup = await lookupTeamForJoin(
    {
      username: searchParams.get('username') ?? undefined,
      code: searchParams.get('code') ?? undefined,
      teamId: searchParams.get('teamId') ?? undefined,
    },
    ctx,
  );

  if (lookup.schemaMissing) {
    return NextResponse.json(
      { error: 'SQL migration 0013_teams_and_projects_module.sql must be applied first.' },
      { status: 503 },
    );
  }

  if (!lookup.team) {
    return NextResponse.json({ team: null, error: 'No matching active team found.' }, { status: 404 });
  }

  return NextResponse.json({ team: lookup.team });
}

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Please sign in to join a team.' }, { status: 401 });
  }

  if (ctx.profile.isSuspended) {
    return NextResponse.json(
      { error: 'Suspended accounts cannot join teams.' },
      { status: 403 },
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server database configuration missing.' }, { status: 503 });
  }

  const rl = checkRateLimit(`team-join:${ctx.userId}:${getClientIp(request)}`, 20, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many join attempts. Wait ${rl.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid join request payload.' }, { status: 400 });
  }

  const parsed = joinTeamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Provide a valid team handle or invitation code.' },
      { status: 400 },
    );
  }

  const { teamId, teamUsername, inviteCode, method, message, skills } = parsed.data;
  const cleanCode = inviteCode?.trim().toUpperCase() || '';

  const lookup = await lookupTeamForJoin(
    {
      teamId,
      username: teamUsername,
      code: cleanCode || undefined,
    },
    ctx,
  );

  if (lookup.schemaMissing) {
    return NextResponse.json(
      { error: 'SQL migration 0013_teams_and_projects_module.sql must be applied first.' },
      { status: 503 },
    );
  }

  const team = lookup.team;
  if (!team || team.status !== 'active') {
    return NextResponse.json(
      { error: 'No matching open/active team found.' },
      { status: 404 },
    );
  }

  if (team.viewerRole) {
    return NextResponse.json(
      { error: 'You are already a member of this team.', alreadyMember: true, workspacePath: `/teams/${team.id}` },
      { status: 409 },
    );
  }

  if (team.memberCount >= team.maxMembers) {
    return NextResponse.json(
      { error: `This team has already reached its ${team.maxMembers}-member capacity limit.` },
      { status: 409 },
    );
  }

  // Check invite code details if joining via invite code / invite URL
  let matchedInvite: {
    id: string;
    role_to_assign: 'member' | 'viewer' | 'co_leader';
    max_uses: number | null;
    uses_count: number;
    expires_at: string | null;
    is_active: boolean;
  } | null = null;

  if (cleanCode) {
    const invRes = await supabaseRestRequest<
      {
        id: string;
        team_id: string;
        role_to_assign: 'member' | 'viewer' | 'co_leader';
        max_uses: number | null;
        uses_count: number;
        expires_at: string | null;
        is_active: boolean;
      }[]
    >(
      `/team_invitations?team_id=eq.${encodeURIComponent(team.id)}&code=eq.${encodeURIComponent(cleanCode)}&is_active=eq.true&limit=1`,
      { useServiceRole: true },
    );
    const inv = invRes.data?.[0];
    if (inv) {
      if (inv.expires_at && new Date(inv.expires_at).getTime() < Date.now()) {
        return NextResponse.json({ error: 'This invitation code has expired.' }, { status: 410 });
      }
      if (inv.max_uses !== null && inv.uses_count >= inv.max_uses) {
        return NextResponse.json({ error: 'This invitation link has reached its usage limit.' }, { status: 410 });
      }
      matchedInvite = inv;
    }
  }

  if (team.joinMode === 'invite_only' && !cleanCode) {
    return NextResponse.json(
      { error: 'This team requires an invitation code or invite link to join.' },
      { status: 403 },
    );
  }

  if (!team.allowJoinRequests && team.joinMode !== 'open' && !matchedInvite) {
    return NextResponse.json(
      { error: 'This team is currently not accepting join requests.' },
      { status: 403 },
    );
  }

  // Open join OR direct valid invitation code when joinMode is 'open' / 'invite_only'
  const directJoinAllowed =
    team.joinMode === 'open' || (team.joinMode === 'invite_only' && Boolean(cleanCode));

  if (directJoinAllowed) {
    const insertMem = await supabaseRestRequest('/team_members', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        team_id: team.id,
        user_id: ctx.userId,
        role: matchedInvite?.role_to_assign ?? 'member',
        skills,
        joined_via: method,
      },
    });

    if (insertMem.error) {
      if (insertMem.code === '23505') {
        return NextResponse.json(
          { error: 'You are already a member of this team.', alreadyMember: true },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: insertMem.error }, { status: 400 });
    }

    await Promise.all([
      matchedInvite
        ? supabaseRestRequest(`/team_invitations?id=eq.${encodeURIComponent(matchedInvite.id)}`, {
            method: 'PATCH',
            useServiceRole: true,
            prefer: 'return=minimal',
            body: { uses_count: matchedInvite.uses_count + 1 },
          })
        : Promise.resolve(),
      recordTeamActivity({
        teamId: team.id,
        actorId: ctx.userId,
        eventType: 'member.joined',
        summary: `${ctx.profile.fullName} joined the team via ${method.replace('_', ' ')}.`,
      }),
      pushTeamNotification({
        userId: team.ownerId,
        title: `New Team Member: ${team.name}`,
        body: `${ctx.profile.fullName} joined ${team.name} (${team.username}).`,
        linkHref: `/teams/${team.id}`,
      }),
    ]);

    revalidatePath('/teams');
    revalidatePath(`/teams/${team.id}`);

    return NextResponse.json({
      success: true,
      joinedDirectly: true,
      workspacePath: `/teams/${team.id}`,
      message: `Joined ${team.name} successfully!`,
    });
  }

  // Approval-based team -> prevent duplicate pending request & notify leader
  if (team.viewerHasPendingRequest) {
    return NextResponse.json(
      { error: 'You already have a pending join request for this team.' },
      { status: 409 },
    );
  }

  const insertReq = await supabaseRestRequest('/team_join_requests', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    body: {
      team_id: team.id,
      user_id: ctx.userId,
      requested_via: method,
      invitation_id: matchedInvite?.id ?? null,
      message,
      skills,
      status: 'pending',
    },
  });

  if (insertReq.error) {
    if (isTeamsSchemaMissing(insertReq.code)) {
      return NextResponse.json(
        { error: 'SQL migration 0013_teams_and_projects_module.sql is required.' },
        { status: 503 },
      );
    }
    if (insertReq.code === '23505') {
      return NextResponse.json(
        { error: 'You already have a pending join request for this team.' },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: insertReq.error }, { status: 400 });
  }

  // Notify team owner & co-leaders
  const leadersRes = await supabaseRestRequest<{ user_id: string }[]>(
    `/team_members?team_id=eq.${encodeURIComponent(team.id)}&role=in.(owner,co_leader)&select=user_id`,
    { useServiceRole: true },
  );
  const leaderIds = Array.from(
    new Set([team.ownerId, ...(leadersRes.data ?? []).map((r) => r.user_id)]),
  );

  await Promise.all([
    recordTeamActivity({
      teamId: team.id,
      actorId: ctx.userId,
      eventType: 'join_request.created',
      summary: `${ctx.profile.fullName} requested to join ${team.name}.`,
    }),
    ...leaderIds.map((uid) =>
      pushTeamNotification({
        userId: uid,
        title: `Join Request for ${team.name}`,
        body: `${ctx.profile.fullName} requested to join ${team.name} (${team.username}). Review it in Team Workspace.`,
        linkHref: `/teams/${team.id}?tab=requests`,
      }),
    ),
  ]);

  revalidatePath('/teams');
  revalidatePath(`/teams/${team.id}`);

  return NextResponse.json({
    success: true,
    joinedDirectly: false,
    requestSubmitted: true,
    message: `Join request sent to ${team.name}. Leaders have been notified!`,
  });
}
