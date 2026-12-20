import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';

export const DEFAULT_ADMIN_ALERT_EMAIL = 'Shivanshusoni67@gmail.com';

export type EmailAlertKind =
  | 'bug_report'
  | 'pending_resource'
  | 'security_incident'
  | 'account_suspension'
  | 'unauthorized_access'
  | 'platform_error';

export type EmailDeliveryStatus = 'sent' | 'skipped_disabled' | 'unconfigured' | 'failed';

export interface EmailSendResult {
  sent: boolean;
  status: EmailDeliveryStatus;
  recipient: string;
  provider: 'resend' | 'none';
  error?: string;
}

interface DbEmailAlertSettingsRow {
  email_alerts_enabled?: boolean;
  alert_on_bug_report?: boolean;
  alert_on_pending_resource?: boolean;
  alert_on_security_incident?: boolean;
  alert_on_account_suspension?: boolean;
  alert_on_unauthorized_access?: boolean;
  alert_on_platform_error?: boolean;
}

export interface EmailConfigurationState {
  configured: boolean;
  recipient: string;
  fromAddress: string;
  provider: 'resend' | 'none';
}

export function getAdminAlertRecipient(): string {
  const envRecipient = process.env.ADMIN_ALERT_EMAIL?.trim();
  return envRecipient && envRecipient.includes('@') ? envRecipient : DEFAULT_ADMIN_ALERT_EMAIL;
}

export function getEmailConfigurationState(): EmailConfigurationState {
  const apiKey = process.env.RESEND_API_KEY?.trim() || '';
  const fromAddress =
    process.env.RESEND_FROM_EMAIL?.trim() || 'BTech Corner Alerts <onboarding@resend.dev>';

  return {
    configured: Boolean(apiKey),
    recipient: getAdminAlertRecipient(),
    fromAddress,
    provider: apiKey ? 'resend' : 'none',
  };
}

function escapeHtml(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function isAlertKindEnabled(kind: EmailAlertKind): Promise<boolean> {
  if (!isSupabaseAdminConfigured()) return true;

  const res = await supabaseRestRequest<DbEmailAlertSettingsRow[]>(
    '/platform_settings?id=eq.1&select=email_alerts_enabled,alert_on_bug_report,alert_on_pending_resource,alert_on_security_incident,alert_on_account_suspension,alert_on_unauthorized_access,alert_on_platform_error&limit=1',
    {
      useServiceRole: true,
      expectedErrorCodes: ['42703', 'PGRST204', '42P01'],
    },
  );

  // If 0010 alert columns aren't migrated yet, allow critical alerts if RESEND_API_KEY is configured
  if (res.error || !res.data?.[0]) {
    return true;
  }

  const row = res.data[0];
  if (row.email_alerts_enabled === false) {
    return false;
  }

  switch (kind) {
    case 'bug_report':
      return row.alert_on_bug_report !== false;
    case 'pending_resource':
      return row.alert_on_pending_resource !== false;
    case 'security_incident':
      return row.alert_on_security_incident !== false;
    case 'account_suspension':
      return row.alert_on_account_suspension !== false;
    case 'unauthorized_access':
      return row.alert_on_unauthorized_access !== false;
    case 'platform_error':
      return row.alert_on_platform_error === true;
    default:
      return true;
  }
}

export async function sendAdminEmailAlert(params: {
  kind: EmailAlertKind;
  subject: string;
  headline: string;
  summary: string;
  fields?: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaPath?: string;
  bypassToggleCheck?: boolean;
}): Promise<EmailSendResult> {
  const cfg = getEmailConfigurationState();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '') || '';
  const actionUrl = params.ctaPath
    ? siteUrl
      ? `${siteUrl}${params.ctaPath.startsWith('/') ? params.ctaPath : `/${params.ctaPath}`}`
      : params.ctaPath
    : '';

  if (!params.bypassToggleCheck) {
    const enabled = await isAlertKindEnabled(params.kind);
    if (!enabled) {
      return {
        sent: false,
        status: 'skipped_disabled',
        recipient: cfg.recipient,
        provider: cfg.provider,
      };
    }
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      sent: false,
      status: 'unconfigured',
      recipient: cfg.recipient,
      provider: 'none',
      error: 'RESEND_API_KEY is not configured in server environment variables.',
    };
  }

  const fieldRowsHtml = (params.fields ?? [])
    .filter((f) => f.value.trim().length > 0)
    .map(
      (f) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:13px;font-weight:600;width:180px;vertical-align:top;">
            ${escapeHtml(f.label)}
          </td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;vertical-align:top;word-break:break-word;">
            ${escapeHtml(f.value)}
          </td>
        </tr>`,
    )
    .join('');

  const html = `
    <div style="font-family:Inter,system-ui,-apple-system,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#2563eb,#4f46e5);padding:18px 24px;color:#ffffff;">
          <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;opacity:0.9;">BTech Corner · Operations Alert</div>
          <h1 style="margin:6px 0 0;font-size:20px;font-weight:600;">${escapeHtml(params.headline)}</h1>
        </div>
        <div style="padding:22px 24px;">
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
            ${escapeHtml(params.summary)}
          </p>
          ${
            fieldRowsHtml
              ? `<table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:18px;">${fieldRowsHtml}</table>`
              : ''
          }
          ${
            actionUrl
              ? `<a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:9999px;font-size:13px;font-weight:600;">${escapeHtml(params.ctaLabel || 'Open Admin Control Center')}</a>`
              : ''
          }
          <p style="margin:20px 0 0;font-size:11px;color:#64748b;">
            Dispatched automatically by BTech Corner server telemetry at ${escapeHtml(new Date().toISOString())}. Never reply with passwords or tokens.
          </p>
        </div>
      </div>
    </div>
  `;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.fromAddress,
        to: [cfg.recipient],
        subject: `[BTech Corner] ${params.subject}`,
        html,
      }),
      cache: 'no-store',
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        sent: false,
        status: 'failed',
        recipient: cfg.recipient,
        provider: 'resend',
        error: `Resend HTTP ${res.status}: ${errText.slice(0, 180) || res.statusText}`,
      };
    }

    return {
      sent: true,
      status: 'sent',
      recipient: cfg.recipient,
      provider: 'resend',
    };
  } catch (err) {
    return {
      sent: false,
      status: 'failed',
      recipient: cfg.recipient,
      provider: 'resend',
      error: err instanceof Error ? err.message : 'Email provider network error.',
    };
  }
}
