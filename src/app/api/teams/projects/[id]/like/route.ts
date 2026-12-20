import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { pushTeamNotification } from '@/lib/teams-mutations';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Sign in to like projects.' }, { status: 401 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server database configuration missing.' }, { status: 503 });
  }

  const projRes = await supabaseRestRequest<
    { id: string; title: string; owner_id: string; moderation_status: string }[]
  >(
    `/projects?id=eq.${encodeURIComponent(id)}&select=id,title,owner_id,moderation_status&limit=1`,
    { useServiceRole: true },
  );
  const project = projRes.data?.[0];
  if (!project || project.moderation_status !== 'published') {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }

  const existing = await supabaseRestRequest<{ id: string }[]>(
    `/project_likes?project_id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(ctx.userId)}&select=id&limit=1`,
    { useServiceRole: true },
  );

  let liked = false;
  if (existing.data?.length) {
    await supabaseRestRequest(
      `/project_likes?project_id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(ctx.userId)}`,
      { method: 'DELETE', useServiceRole: true },
    );
    liked = false;
  } else {
    const ins = await supabaseRestRequest('/project_likes', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: { project_id: id, user_id: ctx.userId },
    });
    if (ins.error && ins.code !== '23505') {
      return NextResponse.json({ error: ins.error }, { status: 400 });
    }
    liked = true;
    if (!ins.error && project.owner_id !== ctx.userId) {
      await pushTeamNotification({
        userId: project.owner_id,
        title: 'Project Liked!',
        body: `${ctx.profile.fullName} liked your project "${project.title}".`,
        linkHref: `/teams/projects/${id}`,
      });
    }
  }

  const countRes = await supabaseRestRequest<{ likes_count: number }[]>(
    `/projects?id=eq.${encodeURIComponent(id)}&select=likes_count&limit=1`,
    { useServiceRole: true },
  );

  revalidatePath('/teams');
  revalidatePath(`/teams/projects/${id}`);

  return NextResponse.json({
    liked,
    likesCount: countRes.data?.[0]?.likes_count ?? 0,
  });
}
