import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { hasRepPermission, requireCollegeRepApiContext } from '@/lib/college-reps';
import { supabaseRestRequest } from '@/lib/supabase/rest';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store, no-cache, must-revalidate' };

const reviewResourceSchema = z.object({
  resourceId: z.string().uuid(),
  action: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(500).optional().default(''),
});

export async function GET(request: Request) {
  const guard = await requireCollegeRepApiContext('resource_review');
  if (!guard.ok) return guard.response;

  const { repCtx } = guard;
  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get('status') || 'pending_review';
  const validStatus =
    statusFilter === 'approved' || statusFilter === 'rejected' || statusFilter === 'all'
      ? statusFilter
      : 'pending_review';

  const parts = [
    `college_id=eq.${encodeURIComponent(repCtx.effectiveCollegeId)}`,
  ];
  if (repCtx.effectiveBranchId) {
    parts.push(`branch_id=eq.${encodeURIComponent(repCtx.effectiveBranchId)}`);
  }
  if (validStatus !== 'all') {
    parts.push(`status=eq.${encodeURIComponent(validStatus)}`);
  }

  const res = await supabaseRestRequest<
    {
      id: string;
      title: string;
      description: string;
      subject_name: string;
      resource_type: string;
      status: string;
      moderation_notes: string | null;
      show_identity?: boolean;
      allow_download?: boolean;
      college_id: string;
      branch_id: string;
      uploader_id: string;
      created_at: string;
      reviewed_at: string | null;
      branches: { name: string; short_name: string } | null;
      semesters: { label: string } | null;
      resource_categories: { name: string } | null;
      profiles: { full_name: string; username: string | null } | null;
    }[]
  >(
    `/resources?${parts.join('&')}&order=created_at.desc&limit=120&select=id,title,description,subject_name,resource_type,status,moderation_notes,show_identity,allow_download,college_id,branch_id,uploader_id,created_at,reviewed_at,branches(name,short_name),semesters(label),resource_categories(name),profiles!resources_uploader_id_fkey(full_name,username)`,
    { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
  );

  if (res.error) {
    return NextResponse.json({ error: res.error }, { status: 500, headers: NO_STORE_HEADERS });
  }

  // Respect uploader privacy preferences — reps only see approved public contributor identity
  const items = (res.data ?? []).map((r) => {
    const showName = r.show_identity !== false || repCtx.isSuperAdmin;
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      subjectName: r.subject_name,
      resourceType: r.resource_type,
      status: r.status,
      moderationNotes: r.moderation_notes,
      allowDownload: r.allow_download !== false,
      collegeId: r.college_id,
      branchId: r.branch_id,
      branchName: r.branches?.short_name || r.branches?.name || 'Branch',
      semesterLabel: r.semesters?.label || '',
      categoryName: r.resource_categories?.name || 'Study Material',
      contributorName: showName
        ? r.profiles?.full_name || 'Verified Student'
        : 'Anonymous Contributor',
      contributorUsername: showName ? (r.profiles?.username ?? null) : null,
      createdAt: r.created_at,
      reviewedAt: r.reviewed_at,
    };
  });

  return NextResponse.json({ resources: items }, { headers: NO_STORE_HEADERS });
}

export async function PATCH(request: Request) {
  const guard = await requireCollegeRepApiContext('resource_approve');
  if (!guard.ok) return guard.response;

  const { repCtx } = guard;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = reviewResourceSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid moderation request.' },
      { status: 400 },
    );
  }

  if (parsed.data.action === 'reject' && parsed.data.reason.trim().length < 3) {
    return NextResponse.json(
      { error: 'Provide a clear rejection reason (at least 3 characters).' },
      { status: 400 },
    );
  }

  const targetRes = await supabaseRestRequest<
    { id: string; title: string; uploader_id: string; college_id: string; branch_id: string; status: string }[]
  >(
    `/resources?id=eq.${encodeURIComponent(parsed.data.resourceId)}&select=id,title,uploader_id,college_id,branch_id,status&limit=1`,
    { useServiceRole: true },
  );
  const target = targetRes.data?.[0];
  if (!target) {
    return NextResponse.json({ error: 'Resource not found.' }, { status: 404 });
  }

  // Strict college & branch isolation check
  if (!hasRepPermission(repCtx, 'resource_approve', target.college_id, target.branch_id)) {
    return NextResponse.json(
      { error: 'You are not authorized to moderate resources outside your assigned college/branch.' },
      { status: 403 },
    );
  }

  const nextStatus = parsed.data.action === 'approve' ? 'approved' : 'rejected';
  const nowIso = new Date().toISOString();

  const patchRes = await supabaseRestRequest<{ id: string; status: string }[]>(
    `/resources?id=eq.${encodeURIComponent(target.id)}&select=id,status`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      body: {
        status: nextStatus,
        moderation_notes: parsed.data.reason.trim() || null,
        reviewed_by: repCtx.auth.userId,
        reviewed_at: nowIso,
      },
    },
  );

  if (patchRes.error || !patchRes.data?.[0] || patchRes.data[0].status !== nextStatus) {
    return NextResponse.json(
      { error: patchRes.error || 'Database did not persist resource status update.' },
      { status: 500 },
    );
  }

  await Promise.allSettled([
    recordAdminAuditLog({
      actorId: repCtx.auth.userId,
      action: `rep.resource_${nextStatus}`,
      targetTable: 'resources',
      targetId: target.id,
      reason: parsed.data.reason.trim() || `Marked ${nextStatus} by College Representative`,
      previousValue: { status: target.status },
      newValue: { status: nextStatus, collegeId: target.college_id, branchId: target.branch_id },
    }),
    supabaseRestRequest('/notifications', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        user_id: target.uploader_id,
        title: `Resource ${nextStatus === 'approved' ? 'Approved' : 'Needs Revision'}`,
        body:
          nextStatus === 'approved'
            ? `"${target.title}" is now approved and live in Study Hub.`
            : `"${target.title}" was rejected: ${parsed.data.reason.trim()}`,
        link_href: `/resources/${target.id}`,
      },
    }),
  ]);

  revalidatePath('/resources');
  revalidatePath(`/resources/${target.id}`);
  revalidatePath('/dashboard/uploads');

  return NextResponse.json({
    success: true,
    status: nextStatus,
    message: `Resource ${nextStatus}.`,
  });
}
