import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { getAdminAnnouncementsData, recordAdminAuditLog } from '@/lib/admin-data';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { adminAnnouncementSchema } from '@/lib/validations/admin';

export async function GET() {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const announcements = await getAdminAnnouncementsData();
  return NextResponse.json({ announcements });
}

export async function POST(request: Request) {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = adminAnnouncementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 },
    );
  }

  const expiresIso =
    parsed.data.expiresAt && !Number.isNaN(Date.parse(parsed.data.expiresAt))
      ? new Date(parsed.data.expiresAt).toISOString()
      : null;

  let resolvedBranchId: string | null = parsed.data.branchId || null;
  if (resolvedBranchId) {
    const selectedBranchRes = await supabaseRestRequest<
      { id: string; college_id: string; code: string; name: string }[]
    >(
      `/branches?id=eq.${encodeURIComponent(resolvedBranchId)}&select=id,college_id,code,name&limit=1`,
      { useServiceRole: true },
    );
    const selectedBranch = selectedBranchRes.data?.[0];
    if (!selectedBranch) {
      return NextResponse.json({ error: 'Selected branch was not found.' }, { status: 400 });
    }
    if (selectedBranch.college_id !== auth.ctx.college.id) {
      const targetBranchRes = await supabaseRestRequest<{ id: string; code: string; name: string }[]>(
        `/branches?college_id=eq.${encodeURIComponent(auth.ctx.college.id)}&is_active=eq.true&select=id,code,name&limit=50`,
        { useServiceRole: true },
      );
      const normCode = selectedBranch.code.trim().toUpperCase();
      const altCode = normCode === 'EC' ? 'ECE' : normCode === 'ECE' ? 'EC' : normCode;
      const normName = selectedBranch.name.trim().toLowerCase();
      const matched = (targetBranchRes.data ?? []).find(
        (b) =>
          b.code.trim().toUpperCase() === normCode ||
          b.code.trim().toUpperCase() === altCode ||
          b.name.trim().toLowerCase() === normName,
      );
      if (!matched) {
        return NextResponse.json(
          {
            error: `Selected branch (${selectedBranch.name}) is not configured under ${auth.ctx.college.shortName}.`,
          },
          { status: 400 },
        );
      }
      resolvedBranchId = matched.id;
    }
  }

  const fullBody = {
    college_id: auth.ctx.college.id,
    branch_id: resolvedBranchId,
    semester_id: parsed.data.semesterId ?? null,
    title: parsed.data.title,
    body: parsed.data.body,
    is_published: parsed.data.isPublished,
    published_at: new Date().toISOString(),
    expires_at: expiresIso,
    created_by: auth.ctx.userId,
  };

  let res = await supabaseRestRequest<{ id: string }[]>('/announcements', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    expectedErrorCodes: ['42703', 'PGRST204'],
    body: fullBody,
  });

  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<{ id: string }[]>('/announcements', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=representation',
      body: {
        college_id: auth.ctx.college.id,
        branch_id: resolvedBranchId,
        semester_id: parsed.data.semesterId ?? null,
        title: parsed.data.title,
        body: parsed.data.body,
        is_published: parsed.data.isPublished,
        published_at: new Date().toISOString(),
        created_by: auth.ctx.userId,
      },
    });
  }

  if (res.error || !res.data?.[0]) {
    return NextResponse.json(
      { error: res.error || 'Could not save announcement.' },
      { status: 500 },
    );
  }

  await recordAdminAuditLog({
    actorId: auth.ctx.userId,
    action: 'announcement.created',
    targetTable: 'announcements',
    targetId: res.data[0].id,
    reason: parsed.data.title,
    metadata: {
      branchId: resolvedBranchId,
      semesterId: parsed.data.semesterId ?? null,
      isPublished: parsed.data.isPublished,
    },
  });

  return NextResponse.json(
    { success: true, id: res.data[0].id, message: 'Announcement created.' },
    { status: 201 },
  );
}
