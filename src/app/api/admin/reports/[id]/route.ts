import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { adminReportUpdateSchema } from '@/lib/validations/admin';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid report ID.' }, { status: 400 });
  }

  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = adminReportUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid report update.' },
      { status: 400 },
    );
  }

  const fullPatch: Record<string, unknown> = {
    status: parsed.data.status,
    resolution_notes: parsed.data.resolutionNotes || null,
    assigned_to: parsed.data.assignedTo ?? null,
    reviewed_by: auth.ctx.userId,
    reviewed_at: new Date().toISOString(),
  };

  let res = await supabaseRestRequest<{ id: string }[]>(
    `/reports?id=eq.${encodeURIComponent(id)}&select=id`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      expectedErrorCodes: ['42703', 'PGRST204', '23514'],
      body: fullPatch,
    },
  );

  // Fallback compatibility if 0008 report schema expansion hasn't run yet
  if (res.error && (res.code === '42703' || res.code === 'PGRST204' || res.code === '23514')) {
    const legacyStatus =
      parsed.data.status === 'resolved' || parsed.data.status === 'dismissed'
        ? parsed.data.status
        : 'open';
    res = await supabaseRestRequest<{ id: string }[]>(
      `/reports?id=eq.${encodeURIComponent(id)}&select=id`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          status: legacyStatus,
          resolution_notes: parsed.data.resolutionNotes || null,
          reviewed_by: auth.ctx.userId,
          reviewed_at: new Date().toISOString(),
        },
      },
    );
  }

  if (res.error) {
    return NextResponse.json({ error: res.error }, { status: 500 });
  }
  if (!res.data || res.data.length === 0) {
    return NextResponse.json({ error: 'Report not found.' }, { status: 404 });
  }

  await recordAdminAuditLog({
    actorId: auth.ctx.userId,
    action: `report.${parsed.data.status}`,
    targetTable: 'reports',
    targetId: id,
    reason: parsed.data.resolutionNotes || null,
    metadata: { assignedTo: parsed.data.assignedTo ?? null },
  });

  return NextResponse.json({ success: true, message: `Report status updated to ${parsed.data.status}.` });
}
