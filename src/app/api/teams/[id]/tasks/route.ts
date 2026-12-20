import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { pushTeamNotification, recordTeamActivity, resolveTeamAccess } from '@/lib/teams-mutations';
import { teamTaskCreateSchema, teamTaskUpdateSchema } from '@/lib/validations/teams';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  if (!access.permissions.canCreateTask) {
    return NextResponse.json(
      { error: 'Viewers cannot create or edit team tasks.' },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid task payload.' }, { status: 400 });
  }

  const parsed = teamTaskCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid task details.' },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const assigneeId = data.assigneeId?.trim() ? data.assigneeId.trim() : null;

  if (assigneeId) {
    const checkAssignee = await supabaseRestRequest<{ id: string }[]>(
      `/team_members?team_id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(assigneeId)}&select=id&limit=1`,
      { useServiceRole: true },
    );
    if (!checkAssignee.data?.length) {
      return NextResponse.json(
        { error: 'Assignee must be a member of this team.' },
        { status: 400 },
      );
    }
  }

  const insertRes = await supabaseRestRequest<{ id: string }[]>('/team_tasks', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    body: {
      team_id: id,
      title: data.title,
      description: data.description,
      status: data.status,
      priority: data.priority,
      assignee_id: assigneeId,
      due_date: data.dueDate?.trim() ? data.dueDate.trim() : null,
      created_by: access.ctx.userId,
    },
  });

  if (insertRes.error) {
    return NextResponse.json({ error: insertRes.error }, { status: 400 });
  }

  await Promise.all([
    recordTeamActivity({
      teamId: id,
      actorId: access.ctx.userId,
      eventType: 'task.created',
      summary: `${access.ctx.profile.fullName} added task "${data.title}".`,
    }),
    assigneeId && assigneeId !== access.ctx.userId
      ? pushTeamNotification({
          userId: assigneeId,
          title: `Task Assigned in ${access.team.name}`,
          body: `${access.ctx.profile.fullName} assigned you "${data.title}".`,
          linkHref: `/teams/${id}?tab=tasks`,
        })
      : Promise.resolve(),
  ]);

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true, task: insertRes.data?.[0] });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const access = await resolveTeamAccess(id);
  if (!access.ok) return access.response;

  if (!access.permissions.canCreateTask) {
    return NextResponse.json({ error: 'Viewers cannot modify tasks.' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid task update payload.' }, { status: 400 });
  }

  const parsed = teamTaskUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid task update.' },
      { status: 400 },
    );
  }

  const existingRes = await supabaseRestRequest<
    { id: string; title: string; assignee_id: string | null; created_by: string; status: string }[]
  >(
    `/team_tasks?id=eq.${encodeURIComponent(parsed.data.taskId)}&team_id=eq.${encodeURIComponent(id)}&limit=1`,
    { useServiceRole: true },
  );
  const existing = existingRes.data?.[0];
  if (!existing) {
    return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
  }

  const isOwnTask =
    existing.assignee_id === access.ctx.userId || existing.created_by === access.ctx.userId;
  if (!access.permissions.canEditAnyTask && !isOwnTask) {
    return NextResponse.json(
      { error: 'Members can only update tasks assigned to or created by them.' },
      { status: 403 },
    );
  }

  const patch: Record<string, unknown> = {};
  if (parsed.data.title !== undefined) patch.title = parsed.data.title;
  if (parsed.data.description !== undefined) patch.description = parsed.data.description;
  if (parsed.data.status !== undefined) patch.status = parsed.data.status;
  if (parsed.data.priority !== undefined) patch.priority = parsed.data.priority;
  if (parsed.data.assigneeId !== undefined) patch.assignee_id = parsed.data.assigneeId || null;
  if (parsed.data.dueDate !== undefined) patch.due_date = parsed.data.dueDate || null;

  const patchRes = await supabaseRestRequest(
    `/team_tasks?id=eq.${encodeURIComponent(existing.id)}`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: patch,
    },
  );
  if (patchRes.error) {
    return NextResponse.json({ error: patchRes.error }, { status: 400 });
  }

  if (parsed.data.status && parsed.data.status !== existing.status) {
    await recordTeamActivity({
      teamId: id,
      actorId: access.ctx.userId,
      eventType: 'task.status_changed',
      summary: `${access.ctx.profile.fullName} moved "${existing.title}" to ${parsed.data.status.replace('_', ' ')}.`,
    });
  }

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

  const { searchParams } = new URL(request.url);
  const taskId = searchParams.get('taskId');
  if (!taskId) {
    return NextResponse.json({ error: 'Missing taskId.' }, { status: 400 });
  }

  const existingRes = await supabaseRestRequest<{ id: string; created_by: string }[]>(
    `/team_tasks?id=eq.${encodeURIComponent(taskId)}&team_id=eq.${encodeURIComponent(id)}&limit=1`,
    { useServiceRole: true },
  );
  const existing = existingRes.data?.[0];
  if (!existing) {
    return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
  }

  if (!access.permissions.canEditAnyTask && existing.created_by !== access.ctx.userId) {
    return NextResponse.json({ error: 'Not authorized to delete this task.' }, { status: 403 });
  }

  await supabaseRestRequest(`/team_tasks?id=eq.${encodeURIComponent(taskId)}`, {
    method: 'DELETE',
    useServiceRole: true,
    prefer: 'return=minimal',
  });

  revalidatePath(`/teams/${id}`);
  return NextResponse.json({ success: true });
}
