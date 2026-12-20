import { NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { requireCollegeRepApiContext } from '@/lib/college-reps';
import { supabaseRestRequest } from '@/lib/supabase/rest';

export const dynamic = 'force-dynamic';

const createAnnouncementSchema = z.object({
  title: z.string().trim().min(4).max(160),
  body: z.string().trim().min(10).max(2000),
  branchId: z.string().uuid().optional().nullable(),
});

export async function POST(request: Request) {
  const guard = await requireCollegeRepApiContext('college_announcements');
  if (!guard.ok) return guard.response;

  const { repCtx } = guard;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = createAnnouncementSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check announcement fields.' },
      { status: 400 },
    );
  }

  // Branch-scoped reps can only announce within their branch; cannot create All-India notices
  let targetBranchId: string | null = parsed.data.branchId || null;
  if (repCtx.effectiveBranchId) {
    if (targetBranchId && targetBranchId !== repCtx.effectiveBranchId) {
      return NextResponse.json(
        { error: 'Branch representatives can only publish announcements for their assigned branch.' },
        { status: 403 },
      );
    }
    targetBranchId = repCtx.effectiveBranchId;
  }

  if (targetBranchId) {
    const brRes = await supabaseRestRequest<{ id: string }[]>(
      `/branches?id=eq.${encodeURIComponent(targetBranchId)}&college_id=eq.${encodeURIComponent(repCtx.effectiveCollegeId)}&select=id&limit=1`,
      { useServiceRole: true },
    );
    if (!brRes.data?.[0]) {
      return NextResponse.json(
        { error: 'Selected branch does not belong to your assigned college.' },
        { status: 400 },
      );
    }
  }

  const insertRes = await supabaseRestRequest<{ id: string }[]>('/announcements', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    body: {
      college_id: repCtx.effectiveCollegeId,
      branch_id: targetBranchId,
      title: parsed.data.title,
      body: parsed.data.body,
      is_published: true,
      published_at: new Date().toISOString(),
      created_by: repCtx.auth.userId,
    },
  });

  if (insertRes.error || !insertRes.data?.[0]) {
    return NextResponse.json(
      { error: insertRes.error || 'Could not publish announcement.' },
      { status: 500 },
    );
  }

  await recordAdminAuditLog({
    actorId: repCtx.auth.userId,
    action: 'rep.announcement_created',
    targetTable: 'announcements',
    targetId: insertRes.data[0].id,
    reason: parsed.data.title,
    newValue: {
      collegeId: repCtx.effectiveCollegeId,
      branchId: targetBranchId,
    },
  });

  return NextResponse.json(
    {
      success: true,
      id: insertRes.data[0].id,
      message: 'College announcement published.',
    },
    { status: 201 },
  );
}
