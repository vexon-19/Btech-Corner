import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { validateProjectImageFile } from '@/lib/file-validation';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { removeTeamsMediaObjects, uploadTeamsMediaObject } from '@/lib/supabase/storage';
import { getTeamsHubBundle, lookupTeamForJoin } from '@/lib/teams';
import {
  generateInviteCode,
  generateTeamCode,
  isTeamsSchemaMissing,
  recordTeamActivity,
} from '@/lib/teams-mutations';
import { createTeamSchema, normalizeTeamUsername } from '@/lib/validations/teams';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Sign in to access Teams & Projects.', code: 'AUTH_REQUIRED' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  const { searchParams } = new URL(request.url);
  const checkUsername = searchParams.get('checkUsername');

  if (checkUsername !== null) {
    const normalized = normalizeTeamUsername(checkUsername);
    if (!/^@[a-z0-9][a-z0-9_-]{2,29}$/.test(normalized)) {
      return NextResponse.json({
        normalized,
        valid: false,
        available: false,
        error: 'Username must be 3–30 characters (lowercase letters, numbers, _, -).',
      });
    }

    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json({ normalized, valid: true, available: true });
    }

    const existing = await supabaseRestRequest<{ id: string }[]>(
      `/teams?username=eq.${encodeURIComponent(normalized)}&select=id&limit=1`,
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
    );

    if (isTeamsSchemaMissing(existing.code)) {
      return NextResponse.json(
        { error: 'SQL migration 0013_teams_and_projects_module.sql has not been applied.' },
        { status: 503 },
      );
    }

    const available = !(existing.data && existing.data.length > 0);
    return NextResponse.json({ normalized, valid: true, available });
  }

  const username = searchParams.get('username') ?? undefined;
  const code = searchParams.get('code') ?? undefined;
  if (username || code) {
    const lookup = await lookupTeamForJoin({ username, code }, ctx);
    if (lookup.schemaMissing) {
      return NextResponse.json(
        { error: 'SQL migration 0013_teams_and_projects_module.sql is pending.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ team: lookup.team });
  }

  const bundle = await getTeamsHubBundle(ctx);
  return NextResponse.json({
    schemaMissing: bundle.schemaMissing,
    exploreTeams: bundle.exploreTeams,
    myTeams: bundle.myTeams,
  });
}

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Please sign in to create a team.' }, { status: 401 });
  }

  if (ctx.profile.isSuspended) {
    return NextResponse.json(
      { error: 'Suspended accounts cannot create teams.' },
      { status: 403 },
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server database configuration missing.' }, { status: 503 });
  }

  const rl = checkRateLimit(`team-create:${ctx.userId}:${getClientIp(request)}`, 6, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many team creation attempts. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let rawFields: Record<string, unknown> = {};
  let logoFile: File | null = null;
  const contentType = request.headers.get('content-type') || '';

  try {
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const maybeLogo = formData.get('logo');
      if (maybeLogo instanceof File && maybeLogo.size > 0) {
        logoFile = maybeLogo;
      }
      rawFields = {
        name: formData.get('name'),
        username: formData.get('username'),
        description: formData.get('description'),
        projectTitle: formData.get('projectTitle'),
        projectCategory: formData.get('projectCategory'),
        requiredSkills: formData.get('requiredSkills') ?? '',
        collegeId: formData.get('collegeId') ?? '',
        branchId: formData.get('branchId') ?? '',
        departmentName: formData.get('departmentName') ?? '',
        leaderUsername: formData.get('leaderUsername') ?? '',
        leaderSkills: formData.get('leaderSkills') ?? '',
        visibility: formData.get('visibility') ?? 'public',
        joinMode: formData.get('joinMode') ?? 'approval',
        allowJoinRequests: formData.get('allowJoinRequests') !== 'false',
        maxMembers: formData.get('maxMembers') ?? 5,
      };
    } else {
      rawFields = (await request.json()) as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json({ error: 'Invalid team submission payload.' }, { status: 400 });
  }

  const parsed = createTeamSchema.safeParse(rawFields);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Check team details and try again.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = parsed.data;

  // Check username uniqueness explicitly before creating media/records
  const existingTeam = await supabaseRestRequest<{ id: string }[]>(
    `/teams?username=eq.${encodeURIComponent(data.username)}&select=id&limit=1`,
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );

  if (isTeamsSchemaMissing(existingTeam.code)) {
    return NextResponse.json(
      { error: 'SQL migration 0013_teams_and_projects_module.sql must be applied in Supabase first.' },
      { status: 503 },
    );
  }

  if (existingTeam.data?.length) {
    return NextResponse.json(
      { error: `Team username ${data.username} is already taken. Choose another handle.` },
      { status: 409 },
    );
  }

  const teamId = crypto.randomUUID();
  const teamCode = generateTeamCode();
  const inviteCode = generateInviteCode();
  let uploadedLogoPath: string | null = null;

  if (logoFile) {
    const validatedLogo = await validateProjectImageFile(logoFile, 'Team logo');
    if (!validatedLogo.ok) {
      return NextResponse.json({ error: validatedLogo.error }, { status: 400 });
    }
    const objPath = `teams/${teamId}/logo-${Date.now()}.${validatedLogo.file.extension}`;
    const up = await uploadTeamsMediaObject(
      objPath,
      validatedLogo.file.buffer,
      validatedLogo.file.mimeType,
    );
    if (!up.ok) {
      return NextResponse.json({ error: up.error }, { status: 500 });
    }
    uploadedLogoPath = up.path;
  }

  const resolvedCollegeId = data.collegeId || ctx.college.id;
  const resolvedBranchId = data.branchId || ctx.branch.id;
  const resolvedDepartment = data.departmentName || ctx.branch.name;

  const insertTeamRes = await supabaseRestRequest<{ id: string }[]>('/teams', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    body: {
      id: teamId,
      team_code: teamCode,
      name: data.name,
      username: data.username,
      logo_path: uploadedLogoPath,
      description: data.description,
      project_title: data.projectTitle,
      project_category: data.projectCategory,
      required_skills: data.requiredSkills,
      college_id: resolvedCollegeId,
      branch_id: resolvedBranchId,
      department_name: resolvedDepartment,
      owner_id: ctx.userId,
      leader_skills: data.leaderSkills,
      visibility: data.visibility,
      join_mode: data.joinMode,
      allow_join_requests: data.allowJoinRequests,
      max_members: data.maxMembers,
      invite_code: inviteCode,
      project_progress: 0,
      status: 'active',
    },
  });

  if (insertTeamRes.error) {
    if (uploadedLogoPath) await removeTeamsMediaObjects([uploadedLogoPath]);
    return NextResponse.json(
      {
        error:
          insertTeamRes.code === '23505'
            ? `Team username ${data.username} is already taken.`
            : insertTeamRes.error,
      },
      { status: insertTeamRes.code === '23505' ? 409 : 400 },
    );
  }

  // Add creator as Owner + create primary active invitation row + update profile skills/handle safely
  await Promise.all([
    supabaseRestRequest('/team_members', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        team_id: teamId,
        user_id: ctx.userId,
        role: 'owner',
        skills: data.leaderSkills,
        joined_via: 'created',
      },
    }),
    supabaseRestRequest('/team_invitations', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        team_id: teamId,
        code: inviteCode,
        created_by: ctx.userId,
        role_to_assign: 'member',
        is_active: true,
      },
    }),
    recordTeamActivity({
      teamId,
      actorId: ctx.userId,
      eventType: 'team.created',
      summary: `${ctx.profile.fullName} created team ${data.name} (${data.username}).`,
    }),
    ...(data.leaderSkills.length || data.leaderUsername
      ? [
          supabaseRestRequest(`/profiles?id=eq.${encodeURIComponent(ctx.userId)}`, {
            method: 'PATCH',
            useServiceRole: true,
            prefer: 'return=minimal',
            expectedErrorCodes: ['42703', 'PGRST204', '23505'],
            body: {
              ...(data.leaderSkills.length ? { skills: data.leaderSkills } : {}),
              ...(data.leaderUsername ? { username: data.leaderUsername } : {}),
            },
          }),
        ]
      : []),
  ]);

  revalidatePath('/teams');
  revalidatePath(`/teams/${teamId}`);

  return NextResponse.json({
    success: true,
    teamId,
    teamCode,
    username: data.username,
    inviteCode,
    invitePath: `/teams/join/${inviteCode}`,
    workspacePath: `/teams/${teamId}`,
  });
}
