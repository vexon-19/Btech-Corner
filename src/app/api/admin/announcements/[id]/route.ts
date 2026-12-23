import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { adminAnnouncementSchema } from '@/lib/validations/admin';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid announcement ID.' }, { status: 400 });
  }

  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = adminAnnouncementSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 },
    );
  }

  const patchData: Record<string, unknown> = {};
  if (parsed.data.title !== undefined) patchData.title = parsed.data.title;
  if (parsed.data.body !== undefined) patchData.body = parsed.data.body;
  if (parsed.data.branchId !== undefined) patchData.branch_id = parsed.data.branchId || null;
  if (parsed.data.semesterId !== undefined) patchData.semester_id = parsed.data.semesterId ?? null;
  if (parsed.data.isPublished !== undefined) patchData.is_published = parsed.data.isPublished;
  if (parsed.data.expiresAt !== undefined) {
    patchData.expires_at =
      parsed.data.expiresAt && !Number.isNaN(Date.parse(parsed.data.expiresAt))
        ? new Date(parsed.data.expiresAt).toISOString()
        : null;
  }

  if (Object.keys(patchData).length === 0) {
    return NextResponse.json({ error: 'No changes provided.' }, { status: 400 });
  }

  const res = await supabaseRestRequest<{ id: string }[]>(
    `/announcements?id=eq.${encodeURIComponent(id)}&select=id`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      body: patchData,
    },
  );
  if (res.error) {
    return NextResponse.json({ error: res.error }, { status: 500 });
  }
  if (!res.data || res.data.length === 0) {
    return NextResponse.json({ error: 'Announcement not found.' }, { status: 404 });
  }

  await recordAdminAuditLog({
    actorId: auth.ctx.userId,
    action: 'announcement.updated',
    targetTable: 'announcements',
    targetId: id,
    reason: parsed.data.title ?? 'Announcement status or targeting updated',
    metadata: patchData,
  });

  return NextResponse.json({ success: true, message: 'Announcement updated.' });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid announcement ID.' }, { status: 400 });
  }

  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const res = await supabaseRestRequest<{ id: string }[]>(
    `/announcements?id=eq.${encodeURIComponent(id)}&select=id`,
    {
      method: 'DELETE',
      useServiceRole: true,
      prefer: 'return=representation',
    },
  );
  if (res.error) {
    return NextResponse.json({ error: res.error }, { status: 500 });
  }
  if (!res.data || res.data.length === 0) {
    return NextResponse.json({ error: 'Announcement not found.' }, { status: 404 });
  }

  await recordAdminAuditLog({
    actorId: auth.ctx.userId,
    action: 'announcement.deleted',
    targetTable: 'announcements',
    targetId: id,
    reason: 'Deleted by administrator',
  });

  return NextResponse.json({ success: true, message: 'Announcement removed.' });
}
