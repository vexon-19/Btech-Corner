import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { isSuperAdminRole, requireAdminApiContext } from '@/lib/admin-auth';
import { getAdminStudentDetail, recordAdminAuditLog } from '@/lib/admin-data';
import { extractRequestClientMeta, recordSecurityEvent } from '@/lib/security-monitor';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { studentModerationSchema } from '@/lib/validations/admin';

function resolveSuspendedUntilIso(
  durationPreset: 'indefinite' | '24h' | '7d' | '30d' | 'custom',
  customIso?: string | null,
): { ok: true; value: string | null } | { ok: false; error: string } {
  const now = Date.now();
  if (durationPreset === 'indefinite') return { ok: true, value: null };
  if (durationPreset === '24h') return { ok: true, value: new Date(now + 24 * 3600 * 1000).toISOString() };
  if (durationPreset === '7d') return { ok: true, value: new Date(now + 7 * 24 * 3600 * 1000).toISOString() };
  if (durationPreset === '30d') return { ok: true, value: new Date(now + 30 * 24 * 3600 * 1000).toISOString() };

  if (!customIso) {
    return { ok: false, error: 'Specify a valid custom suspension end date.' };
  }
  const ts = Date.parse(customIso);
  if (!Number.isFinite(ts) || ts <= now + 60 * 1000) {
    return { ok: false, error: 'Custom suspension expiry must be in the future.' };
  }
  return { ok: true, value: new Date(ts).toISOString() };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid student identifier.' }, { status: 400 });
  }

  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const detail = await getAdminStudentDetail(id);
  if (!detail) {
    return NextResponse.json({ error: 'Student account not found.' }, { status: 404 });
  }

  return NextResponse.json(detail);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid student identifier.' }, { status: 400 });
  }

  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const detail = await getAdminStudentDetail(id);
  if (!detail) {
    return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
  }

  if (detail.student.id === auth.ctx.userId) {
    return NextResponse.json(
      { error: 'You cannot suspend or restore your own active account.' },
      { status: 400 },
    );
  }

  if (isSuperAdminRole(detail.student.role)) {
    return NextResponse.json(
      { error: 'Super Admin accounts are protected from suspension.' },
      { status: 403 },
    );
  }

  if (detail.student.role === 'admin' && !isSuperAdminRole(auth.ctx.profile.role)) {
    return NextResponse.json(
      { error: 'Only Super Admin may moderate another administrator account.' },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }

  const parsed = studentModerationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Validation error.' },
      { status: 400 },
    );
  }

  const suspend = parsed.data.action === 'suspend';
  let suspendedUntilIso: string | null = null;
  if (suspend) {
    const resolved = resolveSuspendedUntilIso(
      parsed.data.durationPreset ?? 'indefinite',
      parsed.data.suspendedUntil,
    );
    if (!resolved.ok) {
      return NextResponse.json({ error: resolved.error }, { status: 400 });
    }
    suspendedUntilIso = resolved.value;
  }

  const nowIso = new Date().toISOString();
  const patchBody: Record<string, unknown> = {
    is_suspended: suspend,
    suspension_reason: suspend ? parsed.data.reason : null,
    suspended_at: suspend ? nowIso : null,
    suspended_by: suspend ? auth.ctx.userId : null,
    suspended_until: suspend ? suspendedUntilIso : null,
  };

  let res = await supabaseRestRequest<{ id: string; is_suspended: boolean }[]>(
    `/profiles?id=eq.${encodeURIComponent(id)}&select=id,is_suspended`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=representation',
      expectedErrorCodes: ['42703', 'PGRST204'],
      body: patchBody,
    },
  );

  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<{ id: string; is_suspended: boolean }[]>(
      `/profiles?id=eq.${encodeURIComponent(id)}&select=id,is_suspended`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        expectedErrorCodes: ['42703', 'PGRST204'],
        body: {
          is_suspended: suspend,
          suspension_reason: suspend ? parsed.data.reason : null,
          suspended_at: suspend ? nowIso : null,
          suspended_by: suspend ? auth.ctx.userId : null,
        },
      },
    );
  }

  if (res.error && (res.code === '42703' || res.code === 'PGRST204')) {
    res = await supabaseRestRequest<{ id: string; is_suspended: boolean }[]>(
      `/profiles?id=eq.${encodeURIComponent(id)}&select=id,is_suspended`,
      {
        method: 'PATCH',
        useServiceRole: true,
        prefer: 'return=representation',
        body: { is_suspended: suspend },
      },
    );
  }

  if (res.error || !res.data?.length) {
    return NextResponse.json(
      { error: res.error || 'Could not persist account moderation state.' },
      { status: 500 },
    );
  }

  const requestId = crypto.randomUUID();
  const clientMeta = extractRequestClientMeta(request);
  const untilLabel = suspendedUntilIso
    ? ` until ${new Date(suspendedUntilIso).toLocaleDateString('en-IN')}`
    : '';

  await Promise.allSettled([
    recordAdminAuditLog({
      actorId: auth.ctx.userId,
      action: suspend ? 'student.suspended' : 'student.restored',
      targetTable: 'profiles',
      targetId: id,
      reason: parsed.data.reason,
      requestId,
      previousValue: {
        isSuspended: detail.student.isSuspended,
        suspendedUntil: detail.student.suspendedUntil ?? null,
      },
      newValue: {
        isSuspended: suspend,
        suspendedUntil: suspendedUntilIso,
      },
      metadata: {
        studentName: detail.student.fullName,
        durationPreset: parsed.data.durationPreset ?? 'indefinite',
      },
    }),
    recordSecurityEvent({
      eventType: suspend ? 'account_suspended' : 'account_restored',
      severity: suspend ? 'medium' : 'info',
      actorUserId: auth.ctx.userId,
      ipHash: clientMeta.ipHash,
      userAgent: clientMeta.userAgent,
      targetPath: `/admin/students/${id}`,
      summary: suspend
        ? `Administrator suspended ${detail.student.fullName}${untilLabel}: ${parsed.data.reason}`
        : `Administrator restored ${detail.student.fullName}: ${parsed.data.reason}`,
      metadata: {
        targetStudentId: id,
        suspendedUntil: suspendedUntilIso,
      },
      emailAlert: suspend
        ? {
            kind: 'account_suspension',
            subject: `Account Suspended: ${detail.student.fullName}`,
            headline: 'Student / Account Suspension Recorded',
            ctaLabel: 'Review Student Account',
            ctaPath: `/admin/students/${id}`,
            fields: [
              { label: 'Target Account', value: detail.student.fullName },
              { label: 'Suspended By', value: auth.ctx.profile.fullName },
              { label: 'Duration', value: suspendedUntilIso ? `Until ${suspendedUntilIso}` : 'Indefinite' },
              { label: 'Reason', value: parsed.data.reason },
            ],
          }
        : undefined,
    }),
    supabaseRestRequest('/notifications', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=minimal',
      body: {
        user_id: id,
        title: suspend ? 'Account Suspended' : 'Account Restored',
        body: suspend
          ? `Your account access has been paused${untilLabel}: ${parsed.data.reason}`
          : 'Your account access has been restored by an administrator.',
        link_href: '/dashboard',
      },
    }),
  ]);

  return NextResponse.json({
    success: true,
    isSuspended: suspend,
    suspendedUntil: suspendedUntilIso,
    message: suspend ? `Account suspended${untilLabel}.` : 'Account restored cleanly.',
  });
}
