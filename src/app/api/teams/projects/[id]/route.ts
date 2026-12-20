import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isAdminRole } from '@/lib/admin-auth';
import { validateProjectImageFile, validateProjectVideoFile } from '@/lib/file-validation';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { removeTeamsMediaObjects, uploadTeamsMediaObject } from '@/lib/supabase/storage';
import { getProjectDetailBundle } from '@/lib/teams';
import { createProjectSchema } from '@/lib/validations/teams';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  const bundle = await getProjectDetailBundle(id, ctx);

  if (bundle.schemaMissing) {
    return NextResponse.json(
      { error: 'SQL migration 0013_teams_and_projects_module.sql is required.' },
      { status: 503 },
    );
  }
  if (!bundle.project) {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }
  return NextResponse.json(bundle);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server database configuration missing.' }, { status: 503 });
  }

  const bundle = await getProjectDetailBundle(id, ctx);
  if (!bundle.project) {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }
  if (!bundle.project.viewerCanEdit) {
    return NextResponse.json({ error: 'You are not allowed to edit this project.' }, { status: 403 });
  }

  const contentType = request.headers.get('content-type') || '';
  let rawFields: Record<string, unknown> = {};
  let newThumbnail: File | null = null;
  let newVideo: File | null = null;
  let newScreenshots: File[] = [];

  try {
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const thumb = formData.get('thumbnail');
      if (thumb instanceof File && thumb.size > 0) newThumbnail = thumb;
      const vid = formData.get('demoVideo');
      if (vid instanceof File && vid.size > 0) newVideo = vid;
      newScreenshots = formData
        .getAll('screenshots')
        .filter((f): f is File => f instanceof File && f.size > 0)
        .slice(0, 4);

      rawFields = {
        title: formData.get('title') ?? bundle.project.title,
        description: formData.get('description') ?? bundle.project.description,
        category: formData.get('category') ?? bundle.project.category,
        technologies: formData.get('technologies') ?? bundle.project.technologies,
        githubUrl: formData.get('githubUrl') ?? bundle.project.githubUrl ?? '',
        liveUrl: formData.get('liveUrl') ?? bundle.project.liveUrl ?? '',
        demoVideoUrl: formData.get('demoVideoUrl') ?? bundle.project.demoVideoUrl ?? '',
        projectStatus: formData.get('projectStatus') ?? bundle.project.projectStatus,
        teamId: formData.get('teamId') ?? bundle.project.teamId ?? '',
        teamMembersText: formData.get('teamMembersText') ?? '',
      };
    } else {
      const json = (await request.json()) as Record<string, unknown>;
      rawFields = {
        title: json.title ?? bundle.project.title,
        description: json.description ?? bundle.project.description,
        category: json.category ?? bundle.project.category,
        technologies: json.technologies ?? bundle.project.technologies,
        githubUrl: json.githubUrl ?? bundle.project.githubUrl ?? '',
        liveUrl: json.liveUrl ?? bundle.project.liveUrl ?? '',
        demoVideoUrl: json.demoVideoUrl ?? bundle.project.demoVideoUrl ?? '',
        projectStatus: json.projectStatus ?? bundle.project.projectStatus,
        teamId: json.teamId ?? bundle.project.teamId ?? '',
        teamMembersText: json.teamMembersText ?? '',
      };
    }
  } catch {
    return NextResponse.json({ error: 'Invalid edit payload.' }, { status: 400 });
  }

  const parsed = createProjectSchema.safeParse(rawFields);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check highlighted fields.' },
      { status: 400 },
    );
  }

  const meta = parsed.data;
  const uploaded: string[] = [];
  const toDeleteAfterSave: string[] = [];

  let nextThumbnailPath = bundle.project.thumbnailPath;
  if (newThumbnail) {
    const validated = await validateProjectImageFile(newThumbnail, 'Project thumbnail');
    if (!validated.ok) return NextResponse.json({ error: validated.error }, { status: 400 });
    const up = await uploadTeamsMediaObject(
      `projects/${bundle.project.id}/thumb-${Date.now()}.${validated.file.extension}`,
      validated.file.buffer,
      validated.file.mimeType,
    );
    if (!up.ok) return NextResponse.json({ error: up.error }, { status: 500 });
    if (bundle.project.thumbnailPath) toDeleteAfterSave.push(bundle.project.thumbnailPath);
    nextThumbnailPath = up.path;
    uploaded.push(up.path);
  }

  let nextScreenshotPaths = bundle.project.screenshotPaths;
  if (newScreenshots.length > 0) {
    const uploadedShots: string[] = [];
    for (let i = 0; i < newScreenshots.length; i += 1) {
      const validated = await validateProjectImageFile(newScreenshots[i], `Screenshot #${i + 1}`);
      if (!validated.ok) {
        await removeTeamsMediaObjects(uploaded);
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      const up = await uploadTeamsMediaObject(
        `projects/${bundle.project.id}/shot-${i + 1}-${Date.now()}.${validated.file.extension}`,
        validated.file.buffer,
        validated.file.mimeType,
      );
      if (!up.ok) {
        await removeTeamsMediaObjects(uploaded);
        return NextResponse.json({ error: up.error }, { status: 500 });
      }
      uploadedShots.push(up.path);
      uploaded.push(up.path);
    }
    toDeleteAfterSave.push(...bundle.project.screenshotPaths);
    nextScreenshotPaths = uploadedShots;
  }

  let nextVideoPath = bundle.project.demoVideoPath;
  if (newVideo) {
    const validated = await validateProjectVideoFile(newVideo);
    if (!validated.ok) {
      await removeTeamsMediaObjects(uploaded);
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }
    const up = await uploadTeamsMediaObject(
      `projects/${bundle.project.id}/demo-${Date.now()}.${validated.file.extension}`,
      validated.file.buffer,
      validated.file.mimeType,
    );
    if (!up.ok) {
      await removeTeamsMediaObjects(uploaded);
      return NextResponse.json({ error: up.error }, { status: 500 });
    }
    if (bundle.project.demoVideoPath) toDeleteAfterSave.push(bundle.project.demoVideoPath);
    nextVideoPath = up.path;
    uploaded.push(up.path);
  }

  const updateBody: Record<string, unknown> = {
    title: meta.title,
    description: meta.description,
    category: meta.category,
    technologies: meta.technologies,
    github_url: meta.githubUrl || null,
    live_url: meta.liveUrl || null,
    demo_video_url: meta.demoVideoUrl || null,
    project_status: meta.projectStatus,
    thumbnail_path: nextThumbnailPath,
    screenshot_paths: nextScreenshotPaths,
    demo_video_path: nextVideoPath,
  };

  if (meta.teamMembersText) {
    updateBody.team_members_display = meta.teamMembersText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12)
      .map((item) => {
        const paren = item.indexOf('(');
        if (paren > 0 && item.endsWith(')')) {
          return {
            name: item.slice(0, paren).trim(),
            role: item.slice(paren + 1, -1).trim() || 'Contributor',
          };
        }
        return { name: item, role: 'Contributor' };
      });
  }

  const patchRes = await supabaseRestRequest(
    `/projects?id=eq.${encodeURIComponent(bundle.project.id)}`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: updateBody,
    },
  );

  if (patchRes.error) {
    await removeTeamsMediaObjects(uploaded);
    return NextResponse.json({ error: patchRes.error }, { status: 400 });
  }

  if (toDeleteAfterSave.length > 0) {
    await removeTeamsMediaObjects(toDeleteAfterSave);
  }

  revalidatePath('/teams');
  revalidatePath(`/teams/projects/${bundle.project.id}`);

  return NextResponse.json({ success: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server database configuration missing.' }, { status: 503 });
  }

  const bundle = await getProjectDetailBundle(id, ctx);
  if (!bundle.project) {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }

  const canDelete =
    bundle.project.ownerId === ctx.userId || isAdminRole(ctx.profile.role);
  if (!canDelete) {
    return NextResponse.json(
      { error: 'Only the project owner or an administrator can delete this project.' },
      { status: 403 },
    );
  }

  const delRes = await supabaseRestRequest(
    `/projects?id=eq.${encodeURIComponent(bundle.project.id)}`,
    {
      method: 'DELETE',
      useServiceRole: true,
      prefer: 'return=minimal',
    },
  );

  if (delRes.error) {
    return NextResponse.json({ error: delRes.error }, { status: 400 });
  }

  const media = [
    ...(bundle.project.thumbnailPath ? [bundle.project.thumbnailPath] : []),
    ...bundle.project.screenshotPaths,
    ...(bundle.project.demoVideoPath ? [bundle.project.demoVideoPath] : []),
  ];
  if (media.length > 0) {
    await removeTeamsMediaObjects(media);
  }

  revalidatePath('/teams');
  revalidatePath('/admin/teams');
  return NextResponse.json({ success: true });
}
