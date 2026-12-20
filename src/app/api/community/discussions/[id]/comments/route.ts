import { NextResponse } from 'next/server';
import { getDiscussionDetail } from '@/lib/community';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { commentActionSchema, createCommentSchema } from '@/lib/validations/community';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid discussion ID.' }, { status: 400 });
  }

  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  if (ctx.profile.isSuspended || !ctx.profile.emailVerified) {
    return NextResponse.json(
      { error: 'A verified active student account is required to reply.' },
      { status: 403 },
    );
  }

  const rate = checkRateLimit(
    `community-reply:${ctx.userId}:${getClientIp(request)}`,
    25,
    10 * 60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Slow down slightly — try again in ${rate.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  const detail = await getDiscussionDetail(ctx, id);
  if (!detail) {
    return NextResponse.json(
      { error: 'Discussion thread not found or outside your branch scope.' },
      { status: 404 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = createCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Invalid reply body.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const commentPayload: Record<string, unknown> = {
    discussion_id: id,
    author_id: ctx.userId,
    body: parsed.data.body,
  };
  if (parsed.data.parentCommentId) {
    commentPayload.parent_comment_id = parsed.data.parentCommentId;
  }

  let insertRes = await supabaseRestRequest<{ id: string }[]>('/comments', {
    method: 'POST',
    accessToken: ctx.accessToken,
    prefer: 'return=representation',
    expectedErrorCodes: ['42703', 'PGRST204'],
    body: commentPayload,
  });

  if (insertRes.error && (insertRes.code === '42703' || insertRes.code === 'PGRST204')) {
    insertRes = await supabaseRestRequest<{ id: string }[]>('/comments', {
      method: 'POST',
      accessToken: ctx.accessToken,
      prefer: 'return=representation',
      body: {
        discussion_id: id,
        author_id: ctx.userId,
        body: parsed.data.body,
      },
    });
  }

  if (insertRes.error) {
    if (insertRes.code === '42P01' || insertRes.code === 'PGRST205') {
      return NextResponse.json(
        {
          error:
            'Replies require applying SQL migration 0007_phase4_contributors_and_community.sql in Supabase.',
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: insertRes.error },
      { status: insertRes.status >= 400 ? insertRes.status : 500 },
    );
  }

  const updatedDetail = await getDiscussionDetail(ctx, id);
  return NextResponse.json(
    {
      success: true,
      commentId: insertRes.data?.[0]?.id ?? null,
      comments: updatedDetail?.comments ?? detail.comments,
    },
    { status: 201 },
  );
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid discussion ID.' }, { status: 400 });
  }

  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = commentActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid comment action.' },
      { status: 400 },
    );
  }

  const detail = await getDiscussionDetail(ctx, id);
  if (!detail) {
    return NextResponse.json({ error: 'Discussion thread not found.' }, { status: 404 });
  }

  const targetComment = detail.comments.find((c) => c.id === parsed.data.commentId);
  if (!targetComment) {
    return NextResponse.json({ error: 'Comment not found in this thread.' }, { status: 404 });
  }

  if (parsed.data.action === 'toggle_helpful') {
    if (targetComment.viewerHasVoted) {
      const delRes = await supabaseRestRequest(
        `/comment_votes?user_id=eq.${encodeURIComponent(ctx.userId)}&comment_id=eq.${encodeURIComponent(targetComment.id)}`,
        { method: 'DELETE', accessToken: ctx.accessToken },
      );
      if (delRes.error) {
        return NextResponse.json({ error: delRes.error }, { status: 500 });
      }
    } else {
      const addRes = await supabaseRestRequest('/comment_votes', {
        method: 'POST',
        accessToken: ctx.accessToken,
        prefer: 'return=minimal',
        body: { user_id: ctx.userId, comment_id: targetComment.id },
      });
      if (addRes.error) {
        return NextResponse.json({ error: addRes.error }, { status: 500 });
      }
    }
  } else if (parsed.data.action === 'toggle_accept') {
    if (!detail.viewerState.isAuthor && !detail.viewerState.isModeratorOrAdmin) {
      return NextResponse.json(
        { error: 'Only the thread author or moderators can accept an answer.' },
        { status: 403 },
      );
    }

    const patchRes = await supabaseRestRequest(
      `/comments?id=eq.${encodeURIComponent(targetComment.id)}`,
      {
        method: 'PATCH',
        accessToken: ctx.accessToken,
        body: { is_accepted: !targetComment.isAccepted },
      },
    );
    if (patchRes.error) {
      return NextResponse.json({ error: patchRes.error }, { status: 500 });
    }
  }

  const refreshed = await getDiscussionDetail(ctx, id);
  return NextResponse.json({
    success: true,
    comments: refreshed?.comments ?? detail.comments,
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const commentId = searchParams.get('commentId') || '';

  if (!UUID_REGEX.test(id) || !UUID_REGEX.test(commentId)) {
    return NextResponse.json({ error: 'Invalid thread or comment ID.' }, { status: 400 });
  }

  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const detail = await getDiscussionDetail(ctx, id);
  if (!detail) {
    return NextResponse.json({ error: 'Discussion thread not found.' }, { status: 404 });
  }

  const targetComment = detail.comments.find((c) => c.id === commentId);
  if (!targetComment) {
    return NextResponse.json({ error: 'Comment not found.' }, { status: 404 });
  }

  if (targetComment.authorId !== ctx.userId && !detail.viewerState.isModeratorOrAdmin) {
    return NextResponse.json(
      { error: 'Only the reply author or moderators can delete this reply.' },
      { status: 403 },
    );
  }

  const delRes = await supabaseRestRequest(`/comments?id=eq.${encodeURIComponent(commentId)}`, {
    method: 'DELETE',
    accessToken: ctx.accessToken,
  });
  if (delRes.error) {
    return NextResponse.json({ error: delRes.error }, { status: 500 });
  }

  const refreshed = await getDiscussionDetail(ctx, id);
  return NextResponse.json({
    success: true,
    comments: refreshed?.comments ?? detail.comments,
  });
}
