import { NextResponse } from 'next/server';
import { getDiscussionDetail } from '@/lib/community';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { updateDiscussionSchema } from '@/lib/validations/community';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid thread ID.' }, { status: 400 });
  }

  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const detail = await getDiscussionDetail(ctx, id);
  if (!detail) {
    return NextResponse.json(
      { error: 'Discussion thread not found or outside your verified branch scope.' },
      { status: 404 },
    );
  }

  return NextResponse.json(detail);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid thread ID.' }, { status: 400 });
  }

  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const detail = await getDiscussionDetail(ctx, id);
  if (!detail) {
    return NextResponse.json({ error: 'Discussion thread not found.' }, { status: 404 });
  }

  if (!detail.viewerState.isAuthor && !detail.viewerState.isModeratorOrAdmin) {
    return NextResponse.json(
      { error: 'Only the thread author or moderators can update this discussion.' },
      { status: 403 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = updateDiscussionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid update fields.' },
      { status: 400 },
    );
  }

  const patchData: Record<string, unknown> = {};
  if (typeof parsed.data.isResolved === 'boolean') {
    patchData.is_resolved = parsed.data.isResolved;
  }
  if (typeof parsed.data.title === 'string') {
    patchData.title = parsed.data.title;
  }
  if (typeof parsed.data.body === 'string') {
    patchData.body = parsed.data.body;
  }
  if (typeof parsed.data.isPinned === 'boolean') {
    if (!detail.viewerState.isModeratorOrAdmin) {
      return NextResponse.json(
        { error: 'Only moderators or administrators can pin discussions.' },
        { status: 403 },
      );
    }
    patchData.is_pinned = parsed.data.isPinned;
  }

  if (Object.keys(patchData).length === 0) {
    return NextResponse.json({ error: 'No valid fields provided.' }, { status: 400 });
  }

  const res = await supabaseRestRequest(`/discussions?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    accessToken: ctx.accessToken,
    body: patchData,
  });

  if (res.error) {
    return NextResponse.json(
      { error: res.error },
      { status: res.status >= 400 ? res.status : 500 },
    );
  }

  return NextResponse.json({ success: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid thread ID.' }, { status: 400 });
  }

  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const detail = await getDiscussionDetail(ctx, id);
  if (!detail) {
    return NextResponse.json({ error: 'Discussion thread not found.' }, { status: 404 });
  }

  if (!detail.viewerState.isAuthor && !detail.viewerState.isModeratorOrAdmin) {
    return NextResponse.json(
      { error: 'Only the author or moderators can delete this thread.' },
      { status: 403 },
    );
  }

  const res = await supabaseRestRequest(`/discussions?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    accessToken: ctx.accessToken,
  });

  if (res.error) {
    return NextResponse.json(
      { error: res.error },
      { status: res.status >= 400 ? res.status : 500 },
    );
  }

  return NextResponse.json({ success: true });
}
