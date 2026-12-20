import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { sendAdminEmailAlert } from '@/lib/email';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { extractRequestClientMeta, hashIdentifier, recordSecurityEvent } from '@/lib/security-monitor';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import {
  removeBugAttachmentObjects,
  uploadBugAttachmentObject,
} from '@/lib/supabase/storage';
import {
  ALLOWED_BUG_ATTACHMENT_MIMES,
  BUG_ATTACHMENT_MAX_BYTES,
  bugReportCreateSchema,
  formatBugCategoryLabel,
} from '@/lib/validations/bug-report';

function generateReportCode(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `BUG-${y}${m}${d}-${suffix}`;
}

function validateAttachmentHeader(buffer: Buffer, mimeType: string, ext: string): boolean {
  if (buffer.length === 0) return false;
  if (mimeType === 'image/png' || ext === 'png') {
    return buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/jpeg' || ext === 'jpg' || ext === 'jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp' || ext === 'webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf' || ext === 'pdf') {
    return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'text/plain' || ext === 'txt' || ext === 'log') {
    return !buffer.subarray(0, 1024).includes(0x00);
  }
  if (mimeType === 'video/webm' || ext === 'webm') {
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x1a &&
      buffer[1] === 0x45 &&
      buffer[2] === 0xdf &&
      buffer[3] === 0xa3
    );
  }
  if (mimeType === 'video/mp4' || ext === 'mp4') {
    return buffer.length >= 8 && buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  return false;
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const clientMeta = extractRequestClientMeta(request);
  const ctx = await getAuthenticatedContext();

  const rateKey = `bug-report:${ctx?.userId || clientMeta.ipHash || ip}`;
  const rate = checkRateLimit(rateKey, 5, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many bug reports submitted recently. Please wait ${rate.retryAfterSeconds}s before submitting again.`,
      },
      { status: 429 },
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: 'Server bug reporting storage is not configured.' },
      { status: 503 },
    );
  }

  const contentType = request.headers.get('content-type') || '';
  let rawFields: Record<string, unknown> = {};
  let attachmentFile: File | null = null;

  if (contentType.includes('multipart/form-data')) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json({ error: 'Invalid form submission.' }, { status: 400 });
    }
    rawFields = {
      title: formData.get('title'),
      category: formData.get('category'),
      severity: formData.get('severity') || 'medium',
      description: formData.get('description'),
      stepsToReproduce: formData.get('stepsToReproduce') ?? '',
      expectedBehavior: formData.get('expectedBehavior') ?? '',
      actualBehavior: formData.get('actualBehavior') ?? '',
      pageUrl: formData.get('pageUrl') ?? '',
      reporterName: formData.get('reporterName') ?? '',
      reporterEmail: formData.get('reporterEmail') ?? '',
      browserInfo: formData.get('browserInfo') ?? '',
    };
    const rawFile = formData.get('attachment');
    if (rawFile instanceof File && rawFile.size > 0) {
      attachmentFile = rawFile;
    }
  } else {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload.' }, { status: 400 });
    }
    if (body && typeof body === 'object') {
      rawFields = body as Record<string, unknown>;
    }
  }

  const parsed = bugReportCreateSchema.safeParse(rawFields);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message || 'Please check the highlighted bug report fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const effectiveReporterName = data.reporterName || ctx?.profile.fullName || 'Anonymous Visitor';
  const effectiveReporterEmail = data.reporterEmail || ctx?.email || null;
  const effectiveBrowserInfo = data.browserInfo || clientMeta.userAgent || null;

  // Dedupe guard (prevent duplicate identical report within 30 minutes)
  const dedupeSeed = [
    ctx?.userId || clientMeta.ipHash || effectiveReporterEmail || 'guest',
    data.category,
    data.title.toLowerCase(),
    data.description.toLowerCase().slice(0, 200),
  ].join('|');
  const dedupeHash = crypto.createHash('sha256').update(dedupeSeed).digest('hex').slice(0, 32);

  const sinceIso = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const dupRes = await supabaseRestRequest<{ id: string; report_code: string }[]>(
    `/bug_reports?dedupe_hash=eq.${encodeURIComponent(dedupeHash)}&created_at=gte.${encodeURIComponent(sinceIso)}&select=id,report_code&limit=1`,
    {
      useServiceRole: true,
      expectedErrorCodes: ['42P01', 'PGRST205'],
    },
  );

  if (dupRes.error && (dupRes.code === '42P01' || dupRes.code === 'PGRST205')) {
    return NextResponse.json(
      {
        error:
          'Bug report storage requires SQL migration 0010_security_bug_reports_and_controls.sql to be applied in Supabase SQL Editor.',
      },
      { status: 503 },
    );
  }

  if (dupRes.data?.length) {
    return NextResponse.json(
      {
        error: `A matching report (${dupRes.data[0].report_code}) was already submitted within the last 30 minutes.`,
      },
      { status: 409 },
    );
  }

  let attachmentMeta: {
    path: string;
    name: string;
    mime: string;
    size: number;
  } | null = null;

  const bugUuid = crypto.randomUUID();
  const reportCode = generateReportCode();

  if (attachmentFile) {
    if (attachmentFile.size > BUG_ATTACHMENT_MAX_BYTES) {
      return NextResponse.json(
        { error: 'Attachment file exceeds the 10 MB size limit.' },
        { status: 400 },
      );
    }

    const mime = (attachmentFile.type || '').toLowerCase();
    const ext = attachmentFile.name.toLowerCase().split('.').pop() || '';
    const allowedExts = new Set(['png', 'jpg', 'jpeg', 'webp', 'pdf', 'txt', 'log', 'mp4', 'webm']);
    if (!allowedExts.has(ext) || (mime && !ALLOWED_BUG_ATTACHMENT_MIMES.has(mime))) {
      return NextResponse.json(
        {
          error:
            'Unsupported attachment format. Upload PNG, JPG, WEBP, PDF, TXT/LOG, MP4, or WEBM (max 10 MB).',
        },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await attachmentFile.arrayBuffer());
    const resolvedMime =
      mime ||
      (ext === 'png'
        ? 'image/png'
        : ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : ext === 'webp'
            ? 'image/webp'
            : ext === 'pdf'
              ? 'application/pdf'
              : ext === 'mp4'
                ? 'video/mp4'
                : ext === 'webm'
                  ? 'video/webm'
                  : 'text/plain');

    if (!validateAttachmentHeader(buffer, resolvedMime, ext)) {
      return NextResponse.json(
        { error: 'Attachment file header did not match its file extension.' },
        { status: 400 },
      );
    }

    const safeName = attachmentFile.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const objectPath = `${reportCode}/${bugUuid}-${safeName}`;
    const up = await uploadBugAttachmentObject(objectPath, buffer, resolvedMime);
    if (!up.ok) {
      return NextResponse.json({ error: up.error }, { status: 500 });
    }

    attachmentMeta = {
      path: up.path,
      name: safeName,
      mime: resolvedMime,
      size: buffer.length,
    };
  }

  // Attempt admin alert email before recording final delivery status accurately
  const emailResult = await sendAdminEmailAlert({
    kind: 'bug_report',
    subject: `Bug Report ${reportCode} [${data.severity.toUpperCase()}]: ${data.title}`,
    headline: `New Bug Report Received (${reportCode})`,
    summary: data.description.slice(0, 500),
    ctaLabel: 'Inspect Bug Report',
    ctaPath: '/admin/bug-reports',
    fields: [
      { label: 'Report ID', value: reportCode },
      { label: 'Title', value: data.title },
      { label: 'Category', value: formatBugCategoryLabel(data.category) },
      { label: 'Severity', value: data.severity.toUpperCase() },
      { label: 'Reporter', value: effectiveReporterName },
      { label: 'Reporter Email', value: effectiveReporterEmail || 'Not provided' },
      { label: 'Affected Page URL', value: data.pageUrl || 'Not specified' },
      { label: 'Browser / Client', value: effectiveBrowserInfo || 'Not captured' },
      {
        label: 'Attachment',
        value: attachmentMeta ? `${attachmentMeta.name} (${attachmentMeta.mime})` : 'None',
      },
    ],
  });

  const insertRes = await supabaseRestRequest<{ id: string; report_code: string }[]>('/bug_reports', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    expectedErrorCodes: ['42P01', 'PGRST205'],
    body: {
      id: bugUuid,
      report_code: reportCode,
      title: data.title,
      category: data.category,
      severity: data.severity,
      description: data.description,
      steps_to_reproduce: data.stepsToReproduce,
      expected_behavior: data.expectedBehavior,
      actual_behavior: data.actualBehavior,
      page_url: data.pageUrl,
      reporter_email: effectiveReporterEmail,
      reporter_name: effectiveReporterName,
      user_id: ctx?.userId ?? null,
      browser_info: effectiveBrowserInfo,
      attachment_path: attachmentMeta?.path ?? null,
      attachment_name: attachmentMeta?.name ?? null,
      attachment_mime: attachmentMeta?.mime ?? null,
      attachment_size: attachmentMeta?.size ?? null,
      status: 'new',
      dedupe_hash: dedupeHash,
      email_delivery_status: emailResult.status,
    },
  });

  if (insertRes.error || !insertRes.data?.length) {
    if (attachmentMeta) {
      await removeBugAttachmentObjects([attachmentMeta.path]);
    }
    return NextResponse.json(
      { error: insertRes.error || 'Could not save bug report in database.' },
      { status: 500 },
    );
  }

  if (data.category === 'security_privacy' || data.severity === 'critical') {
    await recordSecurityEvent({
      eventType: data.category === 'security_privacy' ? 'bug_security_disclosure' : 'bug_critical_reported',
      severity: data.severity === 'critical' ? 'high' : 'medium',
      actorUserId: ctx?.userId ?? null,
      actorEmail: effectiveReporterEmail ? hashIdentifier(effectiveReporterEmail) : null,
      ipHash: clientMeta.ipHash,
      userAgent: clientMeta.userAgent,
      targetPath: data.pageUrl,
      summary: `Submitted ${reportCode}: ${data.title}`,
      metadata: {
        reportCode,
        category: data.category,
        severity: data.severity,
      },
    });
  }

  return NextResponse.json(
    {
      success: true,
      reportId: insertRes.data[0].id,
      reportCode: insertRes.data[0].report_code,
      emailStatus: emailResult.status,
      emailSent: emailResult.sent,
      message: `Thank you! Your bug report (${insertRes.data[0].report_code}) has been saved for administrator review.`,
    },
    { status: 201 },
  );
}
