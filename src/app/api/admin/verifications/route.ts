import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { recordAdminAuditLog } from '@/lib/admin-data';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { pushTeamNotification } from '@/lib/teams-mutations';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guard = await requireAdminApiContext();
  if (!guard.ok) return guard.response;

  const res = await supabaseRestRequest<Record<string, unknown>[]>(
    '/verification_requests?order=created_at.desc&limit=200&select=id,user_id,college_id,method,institutional_email,document_name,document_mime_type,notes,status,review_note,reviewed_at,created_at,profiles!verification_requests_user_id_fkey(full_name,username),colleges(short_name)',
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205', 'PGRST200'] },
  );

  if (res.error && (res.code === '42P01' || res.code === 'PGRST205')) {
    return NextResponse.json({ requests: [], schemaMissing: true });
  }

  return NextResponse.json({ requests: res.data ?? [], schemaMissing: false });
}

export async function PATCH(request: Request) {
  const guard = await requireAdminApiContext();
  if (!guard.ok) return guard.response;

  let body: { requestId?: string; status?: 'approved' | 'rejected'; reviewNote?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (!body.requestId || (body.status !== 'approved' && body.status !== 'rejected')) {
    return NextResponse.json({ error: 'Valid requestId and status required.' }, { status: 400 });
  }

  const reqRes = await supabaseRestRequest<
    { id: string; user_id: string; method: string }[]
  >(
    `/verification_requests?id=eq.${encodeURIComponent(body.requestId)}&select=id,user_id,method&limit=1`,
    { useServiceRole: true },
  );
  const row = reqRes.data?.[0];
  if (!row) return NextResponse.json({ error: 'Verification request not found.' }, { status: 404 });

  const now = new Date().toISOString();
  const verPatch = await supabaseRestRequest<{ id: string; status: string }[]>(
    `/verification_requests?id=eq.${encodeURIComponent(row.id)}&select=id,status`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      body: {
        status: body.status,
        reviewed_by: guard.ctx.userId,
        review_note: body.reviewNote?.trim() || null,
        reviewed_at: now,
      },
    },
  );
  if (verPatch.error || !verPatch.data?.length) {
    return NextResponse.json(
      { error: verPatch.error || 'Could not update verification request.' },
      { status: 500 },
    );
  }

  if (body.status === 'approved') {
    const profPatch = await supabaseRestRequest<{ id: string }[]>(
      `/profiles?id=eq.${encodeURIComponent(row.user_id)}&select=id`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          is_verified: true,
          verified_method: row.method,
          verified_at: now,
        },
      },
    );
    if (profPatch.error || !profPatch.data?.length) {
      return NextResponse.json(
        { error: profPatch.error || 'Request approved, but profile badge update failed.' },
        { status: 500 },
      );
    }
  }

  await pushTeamNotification({
    userId: row.user_id,
    title:
      body.status === 'approved'
        ? 'Your student verification badge is active!'
        : 'Verification request update',
    body:
      body.status === 'approved'
        ? 'Your verified engineering student badge now displays on your public profile.'
        : body.reviewNote || 'Your verification submission could not be approved.',
    linkHref: '/dashboard/verification',
  });

  await recordAdminAuditLog({
    actorId: guard.ctx.userId,
    action: `verification.${body.status}`,
    targetTable: 'profiles',
    targetId: row.user_id,
    reason: body.reviewNote || `Verification ${body.status}`,
  });

  return NextResponse.json({ success: true });
}
