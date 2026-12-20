import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Sign in to bookmark projects.' }, { status: 401 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server database configuration missing.' }, { status: 503 });
  }

  const projRes = await supabaseRestRequest<{ id: string; moderation_status: string }[]>(
    `/projects?id=eq.${encodeURIComponent(id)}&select=id,moderation_status&limit=1`,
    { useServiceRole: true },
  );
  const project = projRes.data?.[0];
  if (!project || project.moderation_status !== 'published') {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }

  const existing = await supabaseRestRequest<{ id: string }[]>(
    `/project_bookmarks?project_id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(ctx.userId)}&select=id&limit=1`,
    { useServiceRole: true },
  );

  let bookmarked = false;
  if (existing.data?.length) {
    await supabaseRestRequest(
      `/project_bookmarks?project_id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(ctx.userId)}`,
      { method: 'DELETE', useServiceRole: true },
    );
    bookmarked = false;
  } else {
    const ins = await supabaseRestRequest('/project_bookmarks', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: { project_id: id, user_id: ctx.userId },
    });
    if (ins.error && ins.code !== '23505') {
      return NextResponse.json({ error: ins.error }, { status: 400 });
    }
    bookmarked = true;
  }

  const countRes = await supabaseRestRequest<{ bookmarks_count: number }[]>(
    `/projects?id=eq.${encodeURIComponent(id)}&select=bookmarks_count&limit=1`,
    { useServiceRole: true },
  );

  revalidatePath('/teams');
  revalidatePath(`/teams/projects/${id}`);

  return NextResponse.json({
    bookmarked,
    bookmarksCount: countRes.data?.[0]?.bookmarks_count ?? 0,
  });
}
