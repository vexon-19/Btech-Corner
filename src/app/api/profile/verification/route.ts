import { NextResponse } from 'next/server';
import { validateDocumentFile } from '@/lib/file-validation';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { uploadVerificationDocumentObject } from '@/lib/supabase/storage';

export const dynamic = 'force-dynamic';

const MAX_VERIFY_DOC_BYTES = 10 * 1024 * 1024; // 10 MB

interface DbVerificationRow {
  id: string;
  user_id: string;
  college_id: string;
  method: 'institutional_email' | 'document';
  institutional_email: string | null;
  document_path: string | null;
  document_name: string | null;
  document_mime_type: string | null;
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export async function GET() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const res = await supabaseRestRequest<DbVerificationRow[]>(
    `/verification_requests?user_id=eq.${encodeURIComponent(ctx.userId)}&order=created_at.desc&limit=10&select=id,user_id,college_id,method,institutional_email,document_name,document_mime_type,notes,status,review_note,reviewed_at,created_at`,
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );

  if (res.error) {
    if (res.code === '42P01' || res.code === 'PGRST205') {
      return NextResponse.json({
        isVerified: Boolean(ctx.profile.isVerified),
        verifiedMethod: ctx.profile.verifiedMethod ?? null,
        requests: [],
        schemaMissing: true,
      });
    }
    return NextResponse.json({ error: 'Could not load verification status.' }, { status: 500 });
  }

  return NextResponse.json({
    isVerified: Boolean(ctx.profile.isVerified),
    verifiedMethod: ctx.profile.verifiedMethod ?? null,
    verifiedAt: ctx.profile.verifiedAt ?? null,
    requests: (res.data ?? []).map((r) => ({
      id: r.id,
      method: r.method,
      institutionalEmail: r.institutional_email,
      documentName: r.document_name,
      hasDocument: Boolean(r.document_name),
      notes: r.notes,
      status: r.status,
      reviewNote: r.review_note,
      reviewedAt: r.reviewed_at,
      createdAt: r.created_at,
    })),
  });
}

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json(
      { error: 'Suspended accounts cannot submit verification requests.' },
      { status: 403 },
    );
  }
  if (ctx.profile.isVerified) {
    return NextResponse.json(
      { error: 'Your student profile is already verified.' },
      { status: 409 },
    );
  }

  const ip = getClientIp(request);
  const limit = checkRateLimit(`verify-req:${ctx.userId}:${ip}`, 5, 30 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many verification requests. Please wait ${limit.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  // Prevent duplicate pending verification request
  const pendingCheck = await supabaseRestRequest<{ id: string }[]>(
    `/verification_requests?user_id=eq.${encodeURIComponent(ctx.userId)}&status=eq.pending&select=id&limit=1`,
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );

  if (pendingCheck.error) {
    if (pendingCheck.code === '42P01' || pendingCheck.code === 'PGRST205') {
      return NextResponse.json(
        { error: 'Verification workflow requires migration 0014_all_india_network.sql.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'Unable to check existing requests.' }, { status: 500 });
  }

  if (pendingCheck.data?.length) {
    return NextResponse.json(
      { error: 'You already have a pending verification request under review.' },
      { status: 409 },
    );
  }

  let method: 'institutional_email' | 'document' = 'institutional_email';
  let institutionalEmail: string | null = null;
  let notes = '';
  let documentPath: string | null = null;
  let documentName: string | null = null;
  let documentMimeType: string | null = null;

  const contentType = request.headers.get('content-type') || '';
  if (contentType.includes('multipart/form-data')) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json({ error: 'Invalid upload payload.' }, { status: 400 });
    }
    const rawMethod = String(formData.get('method') ?? 'document');
    method = rawMethod === 'institutional_email' ? 'institutional_email' : 'document';
    notes = String(formData.get('notes') ?? '').trim().slice(0, 800);
    const rawEmail = String(formData.get('institutionalEmail') ?? '').trim().toLowerCase();

    if (method === 'institutional_email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        return NextResponse.json(
          { error: 'Enter a valid institutional college email address.' },
          { status: 400 },
        );
      }
      if (/@(gmail|yahoo|outlook|hotmail|icloud|protonmail|rediffmail)\./i.test(rawEmail)) {
        return NextResponse.json(
          {
            error:
              'Please enter an official college email (e.g. .edu, .ac.in, or campus domain), or upload your student ID card instead.',
          },
          { status: 400 },
        );
      }
      institutionalEmail = rawEmail;
    } else {
      const file = formData.get('document');
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: 'Upload a valid PDF, PNG, JPEG, or WebP supporting document.' },
          { status: 400 },
        );
      }
      const allowedDocs = ['pdf', 'png', 'jpg', 'jpeg', 'webp'];
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (!allowedDocs.includes(ext)) {
        return NextResponse.json(
          { error: 'Supporting verification documents must be PDF, PNG, JPEG, or WebP.' },
          { status: 400 },
        );
      }
      const validation = await validateDocumentFile(file, MAX_VERIFY_DOC_BYTES);
      if (!validation.ok) {
        return NextResponse.json({ error: validation.error }, { status: 400 });
      }
      const objectPath = `requests/${ctx.userId}/${Date.now()}.${validation.file.extension}`;
      const upload = await uploadVerificationDocumentObject(
        objectPath,
        validation.file.buffer,
        validation.file.mimeType,
      );
      if (!upload.ok) {
        return NextResponse.json({ error: upload.error }, { status: 500 });
      }
      documentPath = upload.path;
      documentName = file.name.slice(0, 140);
      documentMimeType = validation.file.mimeType;
    }
  } else {
    let body: { method?: string; institutionalEmail?: string; notes?: string };
    try {
      body = (await request.json()) as {
        method?: string;
        institutionalEmail?: string;
        notes?: string;
      };
    } catch {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }
    const rawEmail = (body.institutionalEmail ?? '').trim().toLowerCase();
    notes = (body.notes ?? '').trim().slice(0, 800);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return NextResponse.json(
        { error: 'Enter a valid institutional college email address.' },
        { status: 400 },
      );
    }
    if (/@(gmail|yahoo|outlook|hotmail|icloud|protonmail|rediffmail)\./i.test(rawEmail)) {
      return NextResponse.json(
        {
          error:
            'Please use an official college email domain (.edu, .ac.in, etc.), or switch to document upload.',
        },
        { status: 400 },
      );
    }
    method = 'institutional_email';
    institutionalEmail = rawEmail;
  }

  const insertRes = await supabaseRestRequest<DbVerificationRow[]>(
    '/verification_requests',
    {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=representation',
      body: {
        user_id: ctx.userId,
        college_id: ctx.profile.collegeId,
        method,
        institutional_email: institutionalEmail,
        document_path: documentPath,
        document_name: documentName,
        document_mime_type: documentMimeType,
        notes,
        status: 'pending',
      },
    },
  );

  if (insertRes.error) {
    return NextResponse.json(
      { error: 'Could not submit verification request right now.' },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      success: true,
      requestId: insertRes.data?.[0]?.id ?? null,
      message:
        'Verification request submitted securely. Your document is private and visible only to authorized administrators.',
    },
    { status: 201 },
  );
}
