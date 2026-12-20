import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { recordTeamActivity, resolveTeamAccess } from '@/lib/teams-mutations';
import { teamDiscussionSchema } from '@/lib/validations/teams';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  if (!access.permissions.canPostDiscussion) {
    return NextResponse.json(
      { error: 'Viewers cannot post in team discussions.' },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid message payload.' }, { status: 400 });
  }

  const parsed = teamDiscussionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Enter a valid message.' },
      { status: 400 },
    );
  }

  if (parsed.data.parentId) {
    const parentRes = await supabaseRestRequest<{ id: string }[]>(
      `/team_discussions?id=eq.${encodeURIComponent(parsed.data.parentId)}&team_id=eq.${encodeURIComponent(id)}&select=id&limit=1`,
      { useServiceRole: true },
    );
    if (!parentRes.data?.length) {
      return NextResponse.json({ error: 'Parent discussion message not found.' }, { status: 404 });
    }
  }

  const insertRes = await supabaseRestRequest<{ id: string }[]>('/team_discussions', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    body: {
      team_id: id,
      parent_id: parsed.data.parentId || null,
      author_id: access.ctx.userId,
      body: parsed.data.body,
    },
  });

  if (insertRes.error) {
    return NextResponse.json({ error: insertRes.error }, { status: 400 });
  }

  await recordTeamActivity({
    teamId: id,
    actorId: access.ctx.userId,
    eventType: 'discussion.posted',
    summary: `${access.ctx.profile.fullName} posted in team discussions.`,
  });

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true, message: insertRes.data?.[0] });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  const messageId = new URL(request.url).searchParams.get('messageId');
  if (!messageId) {
    return NextResponse.json({ error: 'Missing messageId.' }, { status: 400 });
  }

  const msgRes = await supabaseRestRequest<{ id: string; author_id: string }[]>(
    `/team_discussions?id=eq.${encodeURIComponent(messageId)}&team_id=eq.${encodeURIComponent(id)}&limit=1`,
    { useServiceRole: true },
  );
  const existing = msgRes.data?.[0];
  if (!existing) {
    return NextResponse.json({ error: 'Message not found.' }, { status: 404 });
  }

  if (existing.author_id !== access.ctx.userId && !access.permissions.canManageRoles) {
    return NextResponse.json({ error: 'Not authorized to delete this message.' }, { status: 403 });
  }

  await supabaseRestRequest(`/team_discussions?id=eq.${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
    useServiceRole: true,
    prefer: 'return=minimal',
  });

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true });
}
