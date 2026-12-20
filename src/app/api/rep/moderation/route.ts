import { NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { hasRepPermission, requireCollegeRepApiContext } from '@/lib/college-reps';
import { supabaseRestRequest } from '@/lib/supabase/rest';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store, no-cache, must-revalidate' };

const modActionSchema = z.object({
  discussionId: z.string().uuid(),
  action: z.enum(['hide', 'restore']),
  reason: z.string().trim().min(3, 'Provide a moderation reason.').max(300),
});

export async function GET() {
  const guard = await requireCollegeRepApiContext('college_content_moderate');
  if (!guard.ok) return guard.response;

  const { repCtx } = guard;
  const colEnc = encodeURIComponent(repCtx.effectiveCollegeId);
  const branchClause = repCtx.effectiveBranchId
    ? `&branch_id=eq.${encodeURIComponent(repCtx.effectiveBranchId)}`
    : '';

  const [reportsRes, discussionsRes] = await Promise.all([
    supabaseRestRequest<
      {
        id: string;
        target_type: string | null;
        target_discussion_id: string | null;
        reason: string;
        details: string;
        status: string;
        created_at: string;
        discussions: { id: string; title: string; college_id: string; branch_id: string; is_hidden: boolean } | null;
      }[]
    >(
      '/reports?status=in.(open,under_review)&target_type=eq.discussion&order=created_at.desc&limit=80&select=id,target_type,target_discussion_id,reason,details,status,created_at,discussions:target_discussion_id(id,title,college_id,branch_id,is_hidden)',
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST200'] },
    ),
    supabaseRestRequest<
      {
        id: string;
        title: string;
        body: string;
        college_id: string;
        branch_id: string;
        is_hidden: boolean;
        moderation_reason: string | null;
        created_at: string;
      }[]
    >(
      `/discussions?college_id=eq.${colEnc}${branchClause}&order=created_at.desc&limit=60&select=id,title,body,college_id,branch_id,is_hidden,moderation_reason,created_at`,
      { useServiceRole: true, expectedErrorCodes: ['42703', 'PGRST204'] },
    ),
  ]);

  const scopedReports = (reportsRes.data ?? []).filter(
    (r) =>
      r.discussions &&
      r.discussions.college_id === repCtx.effectiveCollegeId &&
      (!repCtx.effectiveBranchId || r.discussions.branch_id === repCtx.effectiveBranchId),
  );

  return NextResponse.json(
    {
      reports: scopedReports,
      discussions: discussionsRes.data ?? [],
    },
    { headers: NO_STORE_HEADERS },
  );
}

export async function PATCH(request: Request) {
  const guard = await requireCollegeRepApiContext('college_content_moderate');
  if (!guard.ok) return guard.response;

  const { repCtx } = guard;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = modActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Check moderation fields.' },
      { status: 400 },
    );
  }

  const discRes = await supabaseRestRequest<
    { id: string; college_id: string; branch_id: string; title: string }[]
  >(
    `/discussions?id=eq.${encodeURIComponent(parsed.data.discussionId)}&select=id,college_id,branch_id,title&limit=1`,
    { useServiceRole: true },
  );
  const disc = discRes.data?.[0];
  if (!disc) {
    return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
  }

  if (!hasRepPermission(repCtx, 'college_content_moderate', disc.college_id, disc.branch_id)) {
    return NextResponse.json(
      { error: 'Cannot moderate discussions outside your authorized college/branch.' },
      { status: 403 },
    );
  }

  const isHide = parsed.data.action === 'hide';
  const patchRes = await supabaseRestRequest<{ id: string }[]>(
    `/discussions?id=eq.${encodeURIComponent(disc.id)}&select=id`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      body: {
        is_hidden: isHide,
        moderation_reason: isHide ? parsed.data.reason : null,
        moderated_by: repCtx.auth.userId,
        moderated_at: new Date().toISOString(),
      },
    },
  );
  if (patchRes.error || !patchRes.data?.length) {
    return NextResponse.json(
      { error: patchRes.error || 'Could not update discussion moderation status.' },
      { status: 500 },
    );
  }

  await recordAdminAuditLog({
    actorId: repCtx.auth.userId,
    action: `rep.discussion_${parsed.data.action}`,
    targetTable: 'discussions',
    targetId: disc.id,
    reason: parsed.data.reason,
    newValue: { collegeId: disc.college_id, branchId: disc.branch_id, isHidden: isHide },
  });

  return NextResponse.json({
    success: true,
    message: isHide ? 'Discussion hidden pending review.' : 'Discussion restored.',
  });
}
