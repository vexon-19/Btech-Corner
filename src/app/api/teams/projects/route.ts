import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import {
  validateProjectImageFile,
  validateProjectVideoFile,
} from '@/lib/file-validation';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { removeTeamsMediaObjects, uploadTeamsMediaObject } from '@/lib/supabase/storage';
import { getTeamsHubBundle } from '@/lib/teams';
import {
  generateProjectSlug,
  isTeamsSchemaMissing,
  recordTeamActivity,
} from '@/lib/teams-mutations';
import { createProjectSchema } from '@/lib/validations/teams';
import type { ProjectCollaboratorCredit, ProjectSortOption } from '@/types/teams';

export const dynamic = 'force-dynamic';

function parseTeamMembersCredits(
  rawText: string,
  ownerName: string,
  ownerId: string,
): ProjectCollaboratorCredit[] {
  const entries = rawText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 12);

  const list: ProjectCollaboratorCredit[] = entries.map((item) => {
    const colonIdx = item.indexOf('(');
    if (colonIdx > 0 && item.endsWith(')')) {
      return {
        name: item.slice(0, colonIdx).trim(),
        role: item.slice(colonIdx + 1, -1).trim() || 'Contributor',
      };
    }
    return { name: item, role: 'Contributor' };
  });

  if (list.length === 0) {
    return [{ name: ownerName, role: 'Lead Builder', userId: ownerId }];
  }
  return list;
}

export async function GET(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Sign in to access student projects.', code: 'AUTH_REQUIRED' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  const { searchParams } = new URL(request.url);
  const sortParam = searchParams.get('sort') as ProjectSortOption | null;
  const sort: ProjectSortOption =
    sortParam && ['latest', 'trending', 'most_liked', 'most_viewed', 'featured'].includes(sortParam)
      ? sortParam
      : 'latest';

  const bundle = await getTeamsHubBundle(ctx, {
    q: searchParams.get('q') ?? '',
    category: searchParams.get('category') ?? '',
    status: searchParams.get('status') ?? '',
    tech: searchParams.get('tech') ?? '',
    sort,
  });

  return NextResponse.json({
    schemaMissing: bundle.schemaMissing,
    projects: bundle.projects,
    trendingProjects: bundle.trendingProjects,
    featuredProjects: bundle.featuredProjects,
    leaderboard: bundle.leaderboard,
  });
}

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Please sign in to post a project.' }, { status: 401 });
  }

  if (ctx.profile.isSuspended) {
    return NextResponse.json(
      { error: 'Suspended accounts cannot showcase projects.' },
      { status: 403 },
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server database configuration missing.' }, { status: 503 });
  }

  const rl = checkRateLimit(`project-post:${ctx.userId}:${getClientIp(request)}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Upload rate limit reached. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid project multipart submission.' }, { status: 400 });
  }

  const parsed = createProjectSchema.safeParse({
    title: formData.get('title'),
    description: formData.get('description'),
    category: formData.get('category'),
    technologies: formData.get('technologies') ?? '',
    githubUrl: formData.get('githubUrl') ?? '',
    liveUrl: formData.get('liveUrl') ?? '',
    demoVideoUrl: formData.get('demoVideoUrl') ?? '',
    projectStatus: formData.get('projectStatus') ?? 'in_progress',
    teamId: formData.get('teamId') ?? '',
    teamMembersText: formData.get('teamMembersText') ?? '',
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Check highlighted project fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const meta = parsed.data;
  const linkedTeamId = meta.teamId ? meta.teamId : null;

  if (linkedTeamId) {
    const [teamCheck, memberCheck] = await Promise.all([
      supabaseRestRequest<{ id: string; status: string }[]>(
        `/teams?id=eq.${encodeURIComponent(linkedTeamId)}&select=id,status&limit=1`,
        { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
      ),
      supabaseRestRequest<{ role: string }[]>(
        `/team_members?team_id=eq.${encodeURIComponent(linkedTeamId)}&user_id=eq.${encodeURIComponent(ctx.userId)}&select=role&limit=1`,
        { useServiceRole: true },
      ),
    ]);

    if (isTeamsSchemaMissing(teamCheck.code)) {
      return NextResponse.json(
        { error: 'SQL migration 0013_teams_and_projects_module.sql must be applied first.' },
        { status: 503 },
      );
    }

    const teamRow = teamCheck.data?.[0];
    if (!teamRow || teamRow.status === 'suspended' || teamRow.status === 'removed') {
      return NextResponse.json({ error: 'Selected team is not active.' }, { status: 400 });
    }
    const role = memberCheck.data?.[0]?.role;
    if (!role || role === 'viewer') {
      return NextResponse.json(
        { error: 'You must be an Owner, Co-leader, or Member of the selected team to publish its project.' },
        { status: 403 },
      );
    }
  }

  const projectId = crypto.randomUUID();
  const slug = generateProjectSlug(meta.title);
  const uploadedPaths: string[] = [];

  try {
    let thumbnailPath: string | null = null;
    const thumbnailEntry = formData.get('thumbnail');
    if (thumbnailEntry instanceof File && thumbnailEntry.size > 0) {
      const validated = await validateProjectImageFile(thumbnailEntry, 'Project thumbnail');
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      const up = await uploadTeamsMediaObject(
        `projects/${projectId}/thumb-${Date.now()}.${validated.file.extension}`,
        validated.file.buffer,
        validated.file.mimeType,
      );
      if (!up.ok) {
        return NextResponse.json({ error: up.error }, { status: 500 });
      }
      thumbnailPath = up.path;
      uploadedPaths.push(up.path);
    }

    const screenshotPaths: string[] = [];
    const screenshotEntries = formData
      .getAll('screenshots')
      .filter((entry): entry is File => entry instanceof File && entry.size > 0)
      .slice(0, 4);

    for (let i = 0; i < screenshotEntries.length; i += 1) {
      const validated = await validateProjectImageFile(
        screenshotEntries[i],
        `Screenshot #${i + 1}`,
      );
      if (!validated.ok) {
        await removeTeamsMediaObjects(uploadedPaths);
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      const up = await uploadTeamsMediaObject(
        `projects/${projectId}/shot-${i + 1}-${Date.now()}.${validated.file.extension}`,
        validated.file.buffer,
        validated.file.mimeType,
      );
      if (!up.ok) {
        await removeTeamsMediaObjects(uploadedPaths);
        return NextResponse.json({ error: up.error }, { status: 500 });
      }
      screenshotPaths.push(up.path);
      uploadedPaths.push(up.path);
    }

    let demoVideoPath: string | null = null;
    const videoEntry = formData.get('demoVideo');
    if (videoEntry instanceof File && videoEntry.size > 0) {
      const validated = await validateProjectVideoFile(videoEntry);
      if (!validated.ok) {
        await removeTeamsMediaObjects(uploadedPaths);
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      const up = await uploadTeamsMediaObject(
        `projects/${projectId}/demo-${Date.now()}.${validated.file.extension}`,
        validated.file.buffer,
        validated.file.mimeType,
      );
      if (!up.ok) {
        await removeTeamsMediaObjects(uploadedPaths);
        return NextResponse.json({ error: up.error }, { status: 500 });
      }
      demoVideoPath = up.path;
      uploadedPaths.push(up.path);
    }

    const teamMembersDisplay = parseTeamMembersCredits(
      meta.teamMembersText,
      ctx.profile.fullName,
      ctx.userId,
    );

    const insertRes = await supabaseRestRequest<{ id: string }[]>('/projects', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=representation',
      expectedErrorCodes: ['42P01', 'PGRST205'],
      body: {
        id: projectId,
        team_id: linkedTeamId,
        owner_id: ctx.userId,
        title: meta.title,
        slug,
        description: meta.description,
        category: meta.category,
        technologies: meta.technologies,
        thumbnail_path: thumbnailPath,
        screenshot_paths: screenshotPaths,
        demo_video_path: demoVideoPath,
        demo_video_url: meta.demoVideoUrl || null,
        github_url: meta.githubUrl || null,
        live_url: meta.liveUrl || null,
        project_status: meta.projectStatus,
        team_members_display: teamMembersDisplay,
        moderation_status: 'published',
      },
    });

    if (insertRes.error) {
      await removeTeamsMediaObjects(uploadedPaths);
      return NextResponse.json(
        {
          error: isTeamsSchemaMissing(insertRes.code)
            ? 'SQL migration 0013_teams_and_projects_module.sql must be applied first.'
            : insertRes.error,
        },
        { status: isTeamsSchemaMissing(insertRes.code) ? 503 : 400 },
      );
    }

    if (linkedTeamId) {
      await recordTeamActivity({
        teamId: linkedTeamId,
        actorId: ctx.userId,
        eventType: 'project.published',
        summary: `${ctx.profile.fullName} published project "${meta.title}" for the team.`,
      });
    }

    revalidatePath('/teams');
    revalidatePath(`/teams/projects/${projectId}`);
    if (linkedTeamId) revalidatePath(`/teams/${linkedTeamId}`);

    return NextResponse.json({
      success: true,
      projectId,
      detailPath: `/teams/projects/${projectId}`,
      message: 'Project showcased cleanly on BTech Corner!',
    });
  } catch (err) {
    await removeTeamsMediaObjects(uploadedPaths);
    const msg = err instanceof Error ? err.message : 'Unexpected upload error.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
