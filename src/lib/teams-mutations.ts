import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { isAdminRole } from '@/lib/admin-auth';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { getTeamPermissions, type TeamPermissions } from '@/lib/teams-rbac';
import type { AuthenticatedContext } from '@/types/auth';
import type { AchievementBadgeItem, TeamRole, TeamStatus } from '@/types/teams';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface ResolvedTeamAccess {
  ok: true;
  ctx: AuthenticatedContext;
  team: {
    id: string;
    name: string;
    username: string;
    owner_id: string;
    status: TeamStatus;
    max_members: number;
    invite_code: string;
    visibility: 'public' | 'private';
    join_mode: 'open' | 'approval' | 'invite_only';
    logo_path: string | null;
  };
  memberRole: TeamRole | null;
  memberCount: number;
  permissions: TeamPermissions;
  isPlatformAdmin: boolean;
}

export async function resolveTeamAccess(
  teamId: string,
): Promise<ResolvedTeamAccess | { ok: false; response: NextResponse }> {
  if (!UUID_REGEX.test(teamId)) {
    return { ok: false, response: NextResponse.json({ error: 'Invalid team ID.' }, { status: 400 }) };
  }

  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }),
    };
  }

  if (ctx.profile.isSuspended && !isAdminRole(ctx.profile.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Suspended accounts cannot modify team workspaces.' },
        { status: 403 },
      ),
    };
  }

  if (!isSupabaseAdminConfigured()) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Server database configuration missing.' }, { status: 503 }),
    };
  }

  const [teamRes, membersRes] = await Promise.all([
    supabaseRestRequest<
      {
        id: string;
        name: string;
        username: string;
        owner_id: string;
        status: TeamStatus;
        max_members: number;
        invite_code: string;
        visibility: 'public' | 'private';
        join_mode: 'open' | 'approval' | 'invite_only';
        logo_path: string | null;
      }[]
    >(
      `/teams?id=eq.${encodeURIComponent(teamId)}&limit=1&select=id,name,username,owner_id,status,max_members,invite_code,visibility,join_mode,logo_path`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
    supabaseRestRequest<{ user_id: string; role: TeamRole }[]>(
      `/team_members?team_id=eq.${encodeURIComponent(teamId)}&select=user_id,role`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    ),
  ]);

  if (isTeamsSchemaMissing(teamRes.code)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Run SQL migration 0013_teams_and_projects_module.sql first.' },
        { status: 503 },
      ),
    };
  }

  const team = teamRes.data?.[0];
  if (!team || team.status === 'removed') {
    return { ok: false, response: NextResponse.json({ error: 'Team not found.' }, { status: 404 }) };
  }

  const isPlatformAdmin = isAdminRole(ctx.profile.role);
  if (team.status === 'suspended' && !isPlatformAdmin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'This team is currently suspended by platform administration.' },
        { status: 403 },
      ),
    };
  }

  const members = membersRes.data ?? [];
  const memberRow = members.find((m) => m.user_id === ctx.userId) ?? null;
  const permissions = getTeamPermissions(memberRow?.role ?? null, { isPlatformAdmin });

  if (!permissions.canViewWorkspace) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'You must be an active member of this team.' },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    ctx,
    team,
    memberRole: memberRow?.role ?? null,
    memberCount: members.length,
    permissions,
    isPlatformAdmin,
  };
}

export function isTeamsSchemaMissing(code?: string | null): boolean {
  return code === '42P01' || code === 'PGRST205';
}

export function generateTeamCode(): string {
  return `BTC-TM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function generateInviteCode(): string {
  return crypto
    .randomBytes(6)
    .toString('base64url')
    .replace(/[^a-zA-Z0-9]/g, 'X')
    .slice(0, 10)
    .toUpperCase();
}

export function generateProjectSlug(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'project'}-${suffix}`;
}

export function buildTeamsMediaUrl(path: string | null | undefined): string | null {
  if (!path || !path.trim()) return null;
  return `/api/teams/media?path=${encodeURIComponent(path.trim())}`;
}

export async function pushTeamNotification(params: {
  userId: string;
  title: string;
  body: string;
  linkHref?: string | null;
}): Promise<void> {
  if (!isSupabaseAdminConfigured() || !params.userId) return;

  await supabaseRestRequest('/notifications', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    body: {
      user_id: params.userId,
      title: params.title.slice(0, 120),
      body: params.body.slice(0, 400),
      link_href: params.linkHref ?? '/teams',
    },
  });
}

export async function recordTeamActivity(params: {
  teamId: string;
  actorId: string | null;
  eventType: string;
  summary: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  if (!isSupabaseAdminConfigured() || !params.teamId) return;

  await supabaseRestRequest('/team_activity_logs', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    expectedErrorCodes: ['42P01', 'PGRST205'],
    body: {
      team_id: params.teamId,
      actor_id: params.actorId,
      event_type: params.eventType.slice(0, 80),
      summary: params.summary.slice(0, 400),
      metadata: params.metadata ?? {},
    },
  });
}

export function computeUserAchievements(stats: {
  teamsOwned: number;
  teamsJoined: number;
  projectsPosted: number;
  totalLikesReceived: number;
  featuredProjectsCount: number;
  completedTasksCount: number;
}): AchievementBadgeItem[] {
  return [
    {
      slug: 'team-architect',
      name: 'Team Architect',
      description: 'Launched at least 1 student project team.',
      tier: 'starter',
      earned: stats.teamsOwned >= 1,
      progressText: `${Math.min(stats.teamsOwned, 1)}/1 team created`,
    },
    {
      slug: 'project-pioneer',
      name: 'Project Pioneer',
      description: 'Showcased your first project on BTech Corner.',
      tier: 'starter',
      earned: stats.projectsPosted >= 1,
      progressText: `${Math.min(stats.projectsPosted, 1)}/1 project published`,
    },
    {
      slug: 'team-collaborator',
      name: 'Team Collaborator',
      description: 'Joined and collaborated inside active campus teams.',
      tier: 'collaboration',
      earned: stats.teamsJoined >= 1,
      progressText: `${Math.min(stats.teamsJoined, 1)}/1 active team membership`,
    },
    {
      slug: 'task-finisher',
      name: 'Task Finisher',
      description: 'Completed 5 or more sprint tasks across team workspaces.',
      tier: 'collaboration',
      earned: stats.completedTasksCount >= 5,
      progressText: `${Math.min(stats.completedTasksCount, 5)}/5 tasks completed`,
    },
    {
      slug: 'crowd-favorite',
      name: 'Crowd Favorite',
      description: 'Earned 10 or more peer likes on published projects.',
      tier: 'spotlight',
      earned: stats.totalLikesReceived >= 10,
      progressText: `${Math.min(stats.totalLikesReceived, 10)}/10 project likes`,
    },
    {
      slug: 'featured-builder',
      name: 'Featured Builder',
      description: 'Recognized with an Admin Featured Project spotlight.',
      tier: 'elite',
      earned: stats.featuredProjectsCount >= 1,
      progressText: `${Math.min(stats.featuredProjectsCount, 1)}/1 featured spotlight`,
    },
  ];
}
