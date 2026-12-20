import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { adminBugReportUpdateSchema } from '@/lib/validations/admin';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid bug report ID.' }, { status: 400 });
  }

  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const currentRes = await supabaseRestRequest<
    {
      id: string;
      report_code: string;
      title: string;
      status: string;
      assigned_to: string | null;
      user_id: string | null;
    }[]
  >(
    `/bug_reports?id=eq.${encodeURIComponent(id)}&select=id,report_code,title,status,assigned_to,user_id&limit=1`,
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );

  if (currentRes.error && (currentRes.code === '42P01' || currentRes.code === 'PGRST205')) {
    return NextResponse.json(
      { error: 'Run SQL migration 0010_security_bug_reports_and_controls.sql first.' },
      { status: 503 },
    );
  }

  const current = currentRes.data?.[0];
  if (!current) {
    return NextResponse.json({ error: 'Bug report not found.' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = adminBugReportUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid bug report update.' },
      { status: 400 },
    );
  }

  const nowIso = new Date().toISOString();
  const patchRes = await supabaseRestRequest<{ id: string; status: string }[]>(
    `/bug_reports?id=eq.${encodeURIComponent(id)}&select=id,status`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      body: {
        status: parsed.data.status,
        assigned_to: parsed.data.assignedTo ?? null,
        admin_notes: parsed.data.adminNotes.trim() || null,
        resolution_notes: parsed.data.resolutionNotes.trim() || null,
        reviewed_by: auth.ctx.userId,
        reviewed_at: nowIso,
      },
    },
  );

  const updated = patchRes.data?.[0];
  if (patchRes.error || !updated) {
    return NextResponse.json(
      { error: patchRes.error || 'Could not confirm bug report update.' },
      { status: 500 },
    );
  }

  await Promise.allSettled([
    recordAdminAuditLog({
      actorId: auth.ctx.userId,
      action: `bug_report.${parsed.data.status}`,
      targetTable: 'bug_reports',
      targetId: id,
      reason:
        parsed.data.resolutionNotes.trim() ||
        parsed.data.adminNotes.trim() ||
        `Updated status to ${parsed.data.status}`,
      requestId: crypto.randomUUID(),
      previousValue: {
        status: current.status,
        assignedTo: current.assigned_to,
      },
      newValue: {
        status: parsed.data.status,
        assignedTo: parsed.data.assignedTo ?? null,
      },
      metadata: {
        reportCode: current.report_code,
        title: current.title,
      },
    }),
    current.user_id && (parsed.data.status === 'resolved' || parsed.data.status === 'rejected')
      ? supabaseRestRequest('/notifications', {
          method: 'POST',
          useServiceRole: true,
          prefer: 'return=minimal',
          body: {
            user_id: current.user_id,
            title: `Bug Report ${current.report_code} ${
              parsed.data.status === 'resolved' ? 'Resolved' : 'Closed'
            }`,
            body:
              parsed.data.resolutionNotes.trim() ||
              `Your bug report "${current.title}" was marked as ${parsed.data.status}.`,
            link_href: '/dashboard',
          },
        })
      : Promise.resolve(),
  ]);

  revalidatePath('/admin');
  revalidatePath('/admin/bug-reports');

  return NextResponse.json({
    success: true,
    status: updated.status,
    message: `Bug report ${current.report_code} updated to ${updated.status.replace('_', ' ')}.`,
  });
}
