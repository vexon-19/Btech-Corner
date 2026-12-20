import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isAdminRole } from '@/lib/admin-auth';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { pushTeamNotification } from '@/lib/teams-mutations';
import { projectCommentSchema } from '@/lib/validations/teams';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Sign in to post a comment.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json({ error: 'Suspended accounts cannot post comments.' }, { status: 403 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server database configuration missing.' }, { status: 503 });
  }

  const rl = checkRateLimit(`project-comment:${ctx.userId}:${getClientIp(request)}`, 20, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Comment rate limit reached. Wait ${rl.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid comment payload.' }, { status: 400 });
  }

  const parsed = projectCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Enter a valid comment.' },
      { status: 400 },
    );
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

  let parentAuthorId: string | null = null;
  if (parsed.data.parentCommentId) {
    const parentRes = await supabaseRestRequest<{ id: string; author_id: string }[]>(
      `/project_comments?id=eq.${encodeURIComponent(parsed.data.parentCommentId)}&project_id=eq.${encodeURIComponent(id)}&select=id,author_id&limit=1`,
      { useServiceRole: true },
    );
    if (!parentRes.data?.[0]) {
      return NextResponse.json({ error: 'Parent comment not found.' }, { status: 404 });
    }
    parentAuthorId = parentRes.data[0].author_id;
  }

  const insertRes = await supabaseRestRequest<{ id: string }[]>('/project_comments', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    body: {
      project_id: id,
      parent_comment_id: parsed.data.parentCommentId || null,
      author_id: ctx.userId,
      body: parsed.data.body,
    },
  });

  if (insertRes.error) {
    return NextResponse.json({ error: insertRes.error }, { status: 400 });
  }

  const notifyTargets = new Set<string>();
  if (project.owner_id !== ctx.userId) notifyTargets.add(project.owner_id);
  if (parentAuthorId && parentAuthorId !== ctx.userId) notifyTargets.add(parentAuthorId);

  await Promise.all(
    Array.from(notifyTargets).map((uid) =>
      pushTeamNotification({
        userId: uid,
        title: parsed.data.parentCommentId ? `New Reply on "${project.title}"` : `New Comment on "${project.title}"`,
        body: `${ctx.profile.fullName}: "${parsed.data.body.slice(0, 120)}"`,
        linkHref: `/teams/projects/${id}`,
      }),
    ),
  );

  revalidatePath(`/teams/projects/${id}`);
  revalidatePath('/teams');

  return NextResponse.json({ success: true, comment: insertRes.data?.[0] });
}

export async function DELETE(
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

  const commentId = new URL(request.url).searchParams.get('commentId');
  if (!commentId) {
    return NextResponse.json({ error: 'Missing commentId.' }, { status: 400 });
  }

  const existingRes = await supabaseRestRequest<{ id: string; author_id: string }[]>(
    `/project_comments?id=eq.${encodeURIComponent(commentId)}&project_id=eq.${encodeURIComponent(id)}&limit=1`,
    { useServiceRole: true },
  );
  const existing = existingRes.data?.[0];
  if (!existing) {
    return NextResponse.json({ error: 'Comment not found.' }, { status: 404 });
  }

  if (existing.author_id !== ctx.userId && !isAdminRole(ctx.profile.role)) {
    return NextResponse.json({ error: 'Not authorized to remove this comment.' }, { status: 403 });
  }

  await supabaseRestRequest(`/project_comments?id=eq.${encodeURIComponent(commentId)}`, {
    method: 'DELETE',
    useServiceRole: true,
    prefer: 'return=minimal',
  });

  revalidatePath(`/teams/projects/${id}`);
  revalidatePath('/teams');
  return NextResponse.json({ success: true });
}
