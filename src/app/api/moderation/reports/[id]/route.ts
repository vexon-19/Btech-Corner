import { NextResponse } from 'next/server';
import { isStaffRole } from '@/lib/admin-auth';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { reportResolutionSchema } from '@/lib/validations/resource';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  if (!isStaffRole(ctx.profile.role)) {
    return NextResponse.json({ error: 'Moderator or administrator role required.' }, { status: 403 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Server admin configuration missing.' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = reportResolutionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid report resolution.' }, { status: 400 });
  }

  const nextStatus = parsed.data.action === 'resolve' ? 'resolved' : 'dismissed';

  const updateRes = await supabaseRestRequest(`/reports?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    useServiceRole: true,
    body: {
      status: nextStatus,
      resolution_notes: parsed.data.resolutionNotes || null,
      reviewed_by: ctx.userId,
      reviewed_at: new Date().toISOString(),
    },
  });

  if (updateRes.error) {
    return NextResponse.json({ error: updateRes.error }, { status: 400 });
  }

  await supabaseRestRequest('/admin_audit_logs', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    body: {
      actor_id: ctx.userId,
      action: `report.${nextStatus}`,
      target_table: 'reports',
      target_id: id,
      metadata: { resolutionNotes: parsed.data.resolutionNotes || null },
    },
  });

  return NextResponse.json({
    success: true,
    status: nextStatus,
  });
}
