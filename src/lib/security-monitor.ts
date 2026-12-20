import { createHash } from 'crypto';
import { sendAdminEmailAlert, type EmailAlertKind, type EmailSendResult } from '@/lib/email';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';

export type SecuritySeverity = 'info' | 'low' | 'medium' | 'high' | 'critical';

export function hashIdentifier(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  return createHash('sha256').update(raw.trim()).digest('hex').slice(0, 24);
}

export function extractRequestClientMeta(request: Request): {
  ipHash: string | null;
  userAgent: string | null;
} {
  const forwarded = request.headers.get('x-forwarded-for');
  const realIp = request.headers.get('x-real-ip');
  const rawIp = forwarded?.split(',')[0]?.trim() || realIp?.trim() || null;
  const userAgent = request.headers.get('user-agent')?.slice(0, 240) || null;

  return {
    ipHash: hashIdentifier(rawIp),
    userAgent,
  };
}

export async function recordSecurityEvent(params: {
  eventType: string;
  severity?: SecuritySeverity;
  actorUserId?: string | null;
  actorEmail?: string | null;
  ipHash?: string | null;
  userAgent?: string | null;
  resourceId?: string | null;
  targetPath?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
  emailAlert?: {
    kind: EmailAlertKind;
    subject: string;
    headline: string;
    ctaLabel?: string;
    ctaPath?: string;
    fields?: Array<{ label: string; value: string }>;
  };
}): Promise<{ logged: boolean; emailResult?: EmailSendResult }> {
  if (!isSupabaseAdminConfigured()) {
    return { logged: false };
  }

  let emailResult: EmailSendResult | undefined;
  if (params.emailAlert) {
    emailResult = await sendAdminEmailAlert({
      kind: params.emailAlert.kind,
      subject: params.emailAlert.subject,
      headline: params.emailAlert.headline,
      summary: params.summary,
      fields: params.emailAlert.fields,
      ctaLabel: params.emailAlert.ctaLabel ?? 'Open Security Center',
      ctaPath: params.emailAlert.ctaPath ?? '/admin/security',
    });
  }

  const insertRes = await supabaseRestRequest('/security_events', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    expectedErrorCodes: ['42P01', '42703', 'PGRST204'],
    body: {
      event_type: params.eventType,
      severity: params.severity ?? 'medium',
      actor_user_id: params.actorUserId ?? null,
      actor_email: params.actorEmail ?? null,
      ip_hash: params.ipHash ?? null,
      user_agent: params.userAgent ?? null,
      resource_id: params.resourceId ?? null,
      target_path: params.targetPath ?? null,
      summary: params.summary.slice(0, 500),
      metadata: params.metadata ?? {},
      email_alert_sent: Boolean(emailResult?.sent),
    },
  });

  return {
    logged: !insertRes.error,
    emailResult,
  };
}

export async function logResourceAccess(params: {
  resourceId: string;
  userId?: string | null;
  accessMode: 'preview' | 'download' | 'signed_url';
  outcome: 'allowed' | 'denied';
  reasonCode?: string | null;
  ipHash?: string | null;
  userAgent?: string | null;
}): Promise<void> {
  if (!isSupabaseAdminConfigured()) return;

  await supabaseRestRequest('/resource_access_logs', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    expectedErrorCodes: ['42P01', '42703', 'PGRST204'],
    body: {
      resource_id: params.resourceId,
      user_id: params.userId ?? null,
      access_mode: params.accessMode,
      outcome: params.outcome,
      reason_code: params.reasonCode ?? null,
      ip_hash: params.ipHash ?? null,
      user_agent: params.userAgent ?? null,
    },
  });
}

export async function checkUnauthorizedAccessAndAlert(params: {
  resourceId: string;
  userId?: string | null;
  reasonCode: string;
  targetPath: string;
  ipHash: string | null;
  userAgent: string | null;
}): Promise<void> {
  if (!isSupabaseAdminConfigured()) return;

  const sinceIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const filterParts = [
    `outcome=eq.denied`,
    `created_at=gte.${encodeURIComponent(sinceIso)}`,
  ];
  if (params.userId) {
    filterParts.push(`user_id=eq.${encodeURIComponent(params.userId)}`);
  } else if (params.ipHash) {
    filterParts.push(`ip_hash=eq.${encodeURIComponent(params.ipHash)}`);
  }

  const countRes = await supabaseRestRequest<{ id: string }[]>(
    `/resource_access_logs?${filterParts.join('&')}&select=id&limit=10`,
    {
      useServiceRole: true,
      expectedErrorCodes: ['42P01'],
    },
  );

  const deniedCount = countRes.data?.length ?? 0;
  const shouldAlert = deniedCount >= 3;

  await recordSecurityEvent({
    eventType: shouldAlert ? 'unauthorized_download_burst' : 'unauthorized_resource_access',
    severity: shouldAlert ? 'high' : 'low',
    actorUserId: params.userId,
    ipHash: params.ipHash,
    userAgent: params.userAgent,
    resourceId: params.resourceId,
    targetPath: params.targetPath,
    summary: shouldAlert
      ? `Repeated unauthorized file access blocked (${deniedCount} denied attempts in 15 min): ${params.reasonCode}`
      : `Blocked unauthorized resource file access attempt (${params.reasonCode})`,
    metadata: {
      reasonCode: params.reasonCode,
      recentDeniedCount: deniedCount,
    },
    emailAlert: shouldAlert
      ? {
          kind: 'unauthorized_access',
          subject: `Security Alert: Repeated Blocked File Access (${params.reasonCode})`,
          headline: 'Repeated Unauthorized File Access Attempts Blocked',
          ctaPath: '/admin/security',
          fields: [
            { label: 'Reason Code', value: params.reasonCode },
            { label: 'Resource ID', value: params.resourceId },
            { label: 'Actor User ID', value: params.userId || 'Guest / Unauthenticated' },
            { label: 'Client Hash', value: params.ipHash || 'Unavailable' },
            { label: 'Target Path', value: params.targetPath },
            { label: 'Recent Denied Count (15m)', value: String(deniedCount) },
          ],
        }
      : undefined,
  });
}

export async function checkFailedLoginAndAlert(params: {
  portal: 'student' | 'admin';
  identifierLabel: string;
  ipHash: string | null;
  userAgent: string | null;
  reason: string;
}): Promise<void> {
  if (!isSupabaseAdminConfigured()) return;

  const sinceIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const filterParts = [
    `event_type=in.(auth_failed_login,admin_failed_login)`,
    `created_at=gte.${encodeURIComponent(sinceIso)}`,
  ];
  if (params.ipHash) {
    filterParts.push(`ip_hash=eq.${encodeURIComponent(params.ipHash)}`);
  }

  const recentRes = await supabaseRestRequest<{ id: string }[]>(
    `/security_events?${filterParts.join('&')}&select=id&limit=10`,
    {
      useServiceRole: true,
      expectedErrorCodes: ['42P01'],
    },
  );

  const recentCount = (recentRes.data?.length ?? 0) + 1;
  const thresholdReached = recentCount >= (params.portal === 'admin' ? 3 : 5);

  await recordSecurityEvent({
    eventType: params.portal === 'admin' ? 'admin_failed_login' : 'auth_failed_login',
    severity: thresholdReached ? 'high' : params.portal === 'admin' ? 'medium' : 'low',
    ipHash: params.ipHash,
    userAgent: params.userAgent,
    targetPath: params.portal === 'admin' ? '/api/admin/auth/login' : '/api/auth/login',
    summary: thresholdReached
      ? `Repeated ${params.portal} login failures detected (${recentCount} attempts in 15 min) for ${params.identifierLabel}`
      : `Failed ${params.portal} login attempt for ${params.identifierLabel}`,
    metadata: {
      portal: params.portal,
      identifier: params.identifierLabel,
      reason: params.reason,
      attemptsIn15Min: recentCount,
    },
    emailAlert: thresholdReached
      ? {
          kind: 'security_incident',
          subject: `Security Alert: Repeated Failed ${params.portal.toUpperCase()} Logins`,
          headline: `Repeated Failed ${params.portal === 'admin' ? 'Administrator' : 'Student'} Login Attempts`,
          ctaPath: '/admin/security',
          fields: [
            { label: 'Portal', value: params.portal },
            { label: 'Identifier', value: params.identifierLabel },
            { label: 'Reason', value: params.reason },
            { label: 'Attempts in 15 min', value: String(recentCount) },
            { label: 'Client Hash', value: params.ipHash || 'Unavailable' },
          ],
        }
      : undefined,
  });
}

export async function checkUploadBurstAndAlert(params: {
  userId: string;
  userName: string;
  resourceId: string;
  ipHash: string | null;
  userAgent: string | null;
}): Promise<void> {
  if (!isSupabaseAdminConfigured()) return;

  const sinceIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const recentUploads = await supabaseRestRequest<{ id: string }[]>(
    `/resources?uploader_id=eq.${encodeURIComponent(params.userId)}&created_at=gte.${encodeURIComponent(sinceIso)}&select=id&limit=10`,
    { useServiceRole: true },
  );

  const count = recentUploads.data?.length ?? 0;
  if (count >= 5) {
    await recordSecurityEvent({
      eventType: 'upload_spam_burst',
      severity: 'medium',
      actorUserId: params.userId,
      ipHash: params.ipHash,
      userAgent: params.userAgent,
      resourceId: params.resourceId,
      targetPath: '/api/resources/upload',
      summary: `Unusual upload burst detected: ${count} uploads within 10 minutes by ${params.userName}`,
      metadata: { uploadCount10Min: count },
      emailAlert: {
        kind: 'security_incident',
        subject: 'Security Alert: Unusual Resource Upload Burst Detected',
        headline: 'Suspicious Resource Upload Rate Detected',
        ctaPath: '/admin/resources',
        fields: [
          { label: 'Student', value: params.userName },
          { label: 'User ID', value: params.userId },
          { label: 'Uploads in 10 min', value: String(count) },
          { label: 'Latest Resource ID', value: params.resourceId },
        ],
      },
    });
  }
}

export async function resolveSuspensionExpiryIfNeeded(params: {
  userId: string;
  isSuspended: boolean;
  suspendedUntil?: string | null;
  reason?: string | null;
}): Promise<boolean> {
  if (!params.isSuspended || !params.suspendedUntil) {
    return false;
  }

  const expiryMs = Date.parse(params.suspendedUntil);
  if (!Number.isFinite(expiryMs) || expiryMs > Date.now()) {
    return false;
  }

  if (!isSupabaseAdminConfigured()) {
    return false;
  }

  const updateRes = await supabaseRestRequest(
    `/profiles?id=eq.${encodeURIComponent(params.userId)}`,
    {
      method: 'PATCH',
      useServiceRole: true,
      prefer: 'return=minimal',
      expectedErrorCodes: ['42703', 'PGRST204'],
      body: {
        is_suspended: false,
        suspension_reason: null,
        suspended_at: null,
        suspended_by: null,
        suspended_until: null,
      },
    },
  );

  if (updateRes.error) {
    return false;
  }

  await supabaseRestRequest('/admin_audit_logs', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=minimal',
    expectedErrorCodes: ['42703', 'PGRST204'],
    body: {
      actor_id: params.userId,
      action: 'student.auto_restored',
      target_table: 'profiles',
      target_id: params.userId,
      reason: 'Timed account suspension expired automatically.',
      previous_value: {
        isSuspended: true,
        suspendedUntil: params.suspendedUntil,
        suspensionReason: params.reason ?? null,
      },
      new_value: {
        isSuspended: false,
        suspendedUntil: null,
      },
      metadata: {
        automated: true,
      },
    },
  });

  return true;
}
