import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { pushTeamNotification, recordTeamActivity, resolveTeamAccess } from '@/lib/teams-mutations';
import { teamAnnouncementSchema } from '@/lib/validations/teams';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  if (!access.permissions.canPostAnnouncement) {
    return NextResponse.json(
      { error: 'Only Owner or Co-leader can post team announcements.' },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid announcement payload.' }, { status: 400 });
  }

  const parsed = teamAnnouncementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check title and announcement body.' },
      { status: 400 },
    );
  }

  const insertRes = await supabaseRestRequest<{ id: string }[]>('/team_announcements', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    body: {
      team_id: id,
      author_id: access.ctx.userId,
      title: parsed.data.title,
      body: parsed.data.body,
      is_pinned: parsed.data.isPinned,
    },
  });

  if (insertRes.error) {
    return NextResponse.json({ error: insertRes.error }, { status: 400 });
  }

  const membersRes = await supabaseRestRequest<{ user_id: string }[]>(
    `/team_members?team_id=eq.${encodeURIComponent(id)}&select=user_id`,
    { useServiceRole: true },
  );
  const recipientIds = (membersRes.data ?? [])
    .map((m) => m.user_id)
    .filter((uid) => uid !== access.ctx.userId);

  await Promise.all([
    recordTeamActivity({
      teamId: id,
      actorId: access.ctx.userId,
      eventType: 'announcement.posted',
      summary: `${access.ctx.profile.fullName} posted announcement "${parsed.data.title}".`,
    }),
    ...recipientIds.map((uid) =>
      pushTeamNotification({
        userId: uid,
        title: `${access.team.name}: ${parsed.data.title}`,
        body: parsed.data.body.slice(0, 140),
        linkHref: `/teams/${id}?tab=announcements`,
      }),
    ),
  ]);

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true, announcement: insertRes.data?.[0] });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  if (!access.permissions.canPinAnnouncement) {
    return NextResponse.json({ error: 'Only leaders can pin announcements.' }, { status: 403 });
  }

  const parsed = z
    .object({ announcementId: z.string().uuid(), isPinned: z.boolean() })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }

  await supabaseRestRequest(
    `/team_announcements?id=eq.${encodeURIComponent(parsed.data.announcementId)}&team_id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: { is_pinned: parsed.data.isPinned },
    },
  );

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  if (!access.permissions.canPostAnnouncement) {
    return NextResponse.json({ error: 'Only leaders can delete announcements.' }, { status: 403 });
  }

  const announcementId = new URL(request.url).searchParams.get('announcementId');
  if (!announcementId) {
    return NextResponse.json({ error: 'Missing announcementId.' }, { status: 400 });
  }

  await supabaseRestRequest(
    `/team_announcements?id=eq.${encodeURIComponent(announcementId)}&team_id=eq.${encodeURIComponent(id)}`,
    { method: 'DELETE', useServiceRole: true, prefer: 'return=minimal' },
  );

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true });
}
