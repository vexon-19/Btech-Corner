import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { validateProjectImageFile } from '@/lib/file-validation';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { removeTeamsMediaObjects, uploadTeamsMediaObject } from '@/lib/supabase/storage';
import { getTeamWorkspaceDetail } from '@/lib/teams';
import { recordTeamActivity, resolveTeamAccess } from '@/lib/teams-mutations';
import { updateTeamSettingsSchema } from '@/lib/validations/teams';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  const result = await getTeamWorkspaceDetail(id, ctx);

  if (result.schemaMissing) {
    return NextResponse.json(
      { error: 'SQL migration 0013_teams_and_projects_module.sql is required.' },
      { status: 503 },
    );
  }
  if (result.notFound) {
    return NextResponse.json({ error: 'Team not found.' }, { status: 404 });
  }
  if (result.accessDenied) {
    return NextResponse.json({ error: 'Private team workspace.' }, { status: 403 });
  }

  return NextResponse.json(result.detail);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  let rawBody: Record<string, unknown> = {};
  let logoFile: File | null = null;
  const contentType = request.headers.get('content-type') || '';

  try {
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const maybeLogo = formData.get('logo');
      if (maybeLogo instanceof File && maybeLogo.size > 0) logoFile = maybeLogo;
      for (const [k, v] of formData.entries()) {
        if (k === 'logo') continue;
        rawBody[k] = k === 'allowJoinRequests' ? v === 'true' : v;
      }
    } else {
      rawBody = (await request.json()) as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json({ error: 'Invalid settings update payload.' }, { status: 400 });
  }

  const parsed = updateTeamSettingsSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid team settings.' },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const isOnlyProgressUpdate =
    data.projectProgress !== undefined &&
    data.name === undefined &&
    data.description === undefined &&
    data.projectTitle === undefined &&
    data.projectCategory === undefined &&
    data.requiredSkills === undefined &&
    data.visibility === undefined &&
    data.joinMode === undefined &&
    data.allowJoinRequests === undefined &&
    data.maxMembers === undefined &&
    data.status === undefined &&
    !logoFile;

  if (isOnlyProgressUpdate) {
    if (!access.permissions.canUpdateProgress) {
      return NextResponse.json(
        { error: 'Only Owner or Co-leader can update project progress.' },
        { status: 403 },
      );
    }
  } else if (!access.permissions.canUpdateSettings) {
    return NextResponse.json(
      { error: 'Only Owner or Co-leader can update team settings.' },
      { status: 403 },
    );
  }

  if (data.maxMembers !== undefined && data.maxMembers < access.memberCount) {
    return NextResponse.json(
      { error: `Maximum member limit cannot be below current roster count (${access.memberCount}).` },
      { status: 400 },
    );
  }

  let newLogoPath: string | undefined;
  if (logoFile) {
    const validated = await validateProjectImageFile(logoFile, 'Team logo');
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }
    const objPath = `teams/${id}/logo-${Date.now()}.${validated.file.extension}`;
    const up = await uploadTeamsMediaObject(objPath, validated.file.buffer, validated.file.mimeType);
    if (!up.ok) {
      return NextResponse.json({ error: up.error }, { status: 500 });
    }
    newLogoPath = up.path;
  }

  const patchBody: Record<string, unknown> = {};
  if (data.name !== undefined) patchBody.name = data.name;
  if (data.description !== undefined) patchBody.description = data.description;
  if (data.projectTitle !== undefined) patchBody.project_title = data.projectTitle;
  if (data.projectCategory !== undefined) patchBody.project_category = data.projectCategory;
  if (data.requiredSkills !== undefined) patchBody.required_skills = data.requiredSkills;
  if (data.visibility !== undefined) patchBody.visibility = data.visibility;
  if (data.joinMode !== undefined) patchBody.join_mode = data.joinMode;
  if (data.allowJoinRequests !== undefined) patchBody.allow_join_requests = data.allowJoinRequests;
  if (data.maxMembers !== undefined) patchBody.max_members = data.maxMembers;
  if (data.projectProgress !== undefined) patchBody.project_progress = data.projectProgress;
  if (data.status !== undefined) patchBody.status = data.status;
  if (newLogoPath !== undefined) patchBody.logo_path = newLogoPath;

  const updateRes = await supabaseRestRequest(`/teams?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    useServiceRole: true,
    prefer: 'return=minimal',
    body: patchBody,
  });

  if (updateRes.error) {
    if (newLogoPath) await removeTeamsMediaObjects([newLogoPath]);
    return NextResponse.json({ error: updateRes.error }, { status: 400 });
  }

  if (newLogoPath && access.team.logo_path) {
    await removeTeamsMediaObjects([access.team.logo_path]);
  }

  await recordTeamActivity({
    teamId: id,
    actorId: access.ctx.userId,
    eventType: isOnlyProgressUpdate ? 'team.progress_updated' : 'team.settings_updated',
    summary: isOnlyProgressUpdate
      ? `${access.ctx.profile.fullName} updated project progress to ${data.projectProgress}%.`
      : `${access.ctx.profile.fullName} updated team settings.`,
  });

  revalidatePath('/teams');
  revalidatePath(`/teams/${id}`);

  return NextResponse.json({ success: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  if (!access.permissions.canDeleteTeam) {
    return NextResponse.json(
      { error: 'Only the team Owner or a platform administrator can delete this team.' },
      { status: 403 },
    );
  }

  const filesRes = await supabaseRestRequest<{ file_path: string }[]>(
    `/team_files?team_id=eq.${encodeURIComponent(id)}&select=file_path`,
    { useServiceRole: true },
  );

  const delRes = await supabaseRestRequest(`/teams?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    useServiceRole: true,
    prefer: 'return=minimal',
  });

  if (delRes.error) {
    return NextResponse.json({ error: delRes.error }, { status: 400 });
  }

  const mediaToRemove = [
    ...(access.team.logo_path ? [access.team.logo_path] : []),
    ...(filesRes.data ?? []).map((f) => f.file_path),
  ];
  if (mediaToRemove.length) {
    await removeTeamsMediaObjects(mediaToRemove);
  }

  revalidatePath('/teams');
  revalidatePath('/admin/teams');

  return NextResponse.json({ success: true });
}
