import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isAdminRole } from '@/lib/admin-auth';
import { sendAdminEmailAlert } from '@/lib/email';
import {
  MAX_DOCUMENT_BYTES,
  validateCoverImageFile,
  validateDocumentFile,
} from '@/lib/file-validation';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { checkUploadBurstAndAlert, extractRequestClientMeta } from '@/lib/security-monitor';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import {
  removePrivateResourceObjects,
  sanitizeStorageSegment,
  uploadPrivateResourceObject,
} from '@/lib/supabase/storage';
import { resourceMetadataSchema } from '@/lib/validations/resource';

interface DbUploadPolicyRow {
  max_upload_mb?: number;
  require_resource_approval?: boolean;
}

export async function POST(request: Request) {
  try {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  if (!ctx.profile.emailVerified) {
    return NextResponse.json(
      { error: 'Please verify your email address before uploading study resources.' },
      { status: 403 },
    );
  }

  if (ctx.profile.isSuspended) {
    return NextResponse.json(
      { error: 'Suspended accounts cannot upload resources.' },
      { status: 403 },
    );
  }

  const ip = getClientIp(request);
  const limit = checkRateLimit(`upload:${ctx.userId}:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Upload limit reached. Please wait ${limit.retryAfterSeconds}s before submitting again.`,
      },
      { status: 429 },
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: 'Storage service credentials are not configured on the server.' },
      { status: 503 },
    );
  }

  // Load current upload limit & moderation policy configured by Super Admin
  let maxUploadMb = 25;
  let requireApproval = true;
  const policyRes = await supabaseRestRequest<DbUploadPolicyRow[]>(
    '/platform_settings?id=eq.1&select=max_upload_mb,require_resource_approval&limit=1',
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205', '42703'] },
  );
  if (!policyRes.error && policyRes.data?.[0]) {
    if (typeof policyRes.data[0].max_upload_mb === 'number' && policyRes.data[0].max_upload_mb >= 1) {
      maxUploadMb = Math.min(100, policyRes.data[0].max_upload_mb);
    }
    if (typeof policyRes.data[0].require_resource_approval === 'boolean') {
      requireApproval = policyRes.data[0].require_resource_approval;
    }
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid multipart form submission.' }, { status: 400 });
  }

  const rawFile = formData.get('file');
  if (!(rawFile instanceof File)) {
    return NextResponse.json({ error: 'Please attach a valid academic resource file.' }, { status: 400 });
  }

  const maxBytes = maxUploadMb > 0 ? maxUploadMb * 1024 * 1024 : MAX_DOCUMENT_BYTES;
  const docValidation = await validateDocumentFile(rawFile, maxBytes);
  if (!docValidation.ok) {
    return NextResponse.json({ error: docValidation.error }, { status: 400 });
  }

  const rawCover = formData.get('coverImage');
  let validatedCover: Awaited<ReturnType<typeof validateCoverImageFile>> | null = null;
  if (rawCover instanceof File && rawCover.size > 0) {
    validatedCover = await validateCoverImageFile(rawCover);
    if (!validatedCover.ok) {
      return NextResponse.json({ error: validatedCover.error }, { status: 400 });
    }
  }

  const metadataParsed = resourceMetadataSchema.safeParse({
    title: formData.get('title'),
    description: formData.get('description'),
    categoryId: formData.get('categoryId'),
    academicYear: formData.get('academicYear'),
    semesterId: formData.get('semesterId'),
    subjectName: formData.get('subjectName'),
    unitLabel: formData.get('unitLabel') ?? '',
    resourceType: formData.get('resourceType'),
    academicSession: formData.get('academicSession'),
    tags: formData.get('tags') ?? '',
    isCollegeWide: formData.get('isCollegeWide') === 'true',
    allowDownload: formData.get('allowDownload'),
    showIdentity: formData.get('showIdentity'),
  });

  if (!metadataParsed.success) {
    return NextResponse.json(
      {
        error:
          metadataParsed.error.issues[0]?.message ||
          'Please review the highlighted resource metadata fields.',
        fieldErrors: metadataParsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const meta = metadataParsed.data;

  // Verify category and semester exist & are active under authenticated user's JWT
  const [catRes, semRes] = await Promise.all([
    supabaseRestRequest<{ id: number }[]>(
      `/resource_categories?id=eq.${meta.categoryId}&select=id`,
      { accessToken: ctx.accessToken },
    ),
    supabaseRestRequest<{ id: number }[]>(
      `/semesters?number=eq.${meta.semesterId}&is_active=eq.true&select=id`,
      { accessToken: ctx.accessToken },
    ),
  ]);

  if (catRes.error || semRes.error) {
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? `Academic metadata check failed: ${catRes.error || semRes.error}`
            : 'Unable to validate resource category or semester right now.',
      },
      { status: 500 },
    );
  }

  if (!catRes.data?.length) {
    return NextResponse.json({ error: 'Selected resource category is invalid.' }, { status: 400 });
  }

  const semesterDbId = semRes.data?.[0]?.id;
  if (!semesterDbId) {
    return NextResponse.json({ error: 'Selected semester is invalid.' }, { status: 400 });
  }

  // Duplicate file detection within same college + branch + semester
  const dupRes = await supabaseRestRequest<{ id: string; title: string }[]>(
    `/resources?college_id=eq.${encodeURIComponent(ctx.college.id)}&branch_id=eq.${encodeURIComponent(ctx.branch.id)}&semester_id=eq.${semesterDbId}&file_sha256=eq.${encodeURIComponent(docValidation.file.sha256)}&status=neq.rejected&select=id,title`,
    { useServiceRole: true },
  );

  if (dupRes.error) {
    console.error('[BTech Corner /api/resources/upload Duplicate Check Error]', {
      error: dupRes.error,
      code: dupRes.code,
    });
    return NextResponse.json(
      { error: 'Could not verify duplicate resource status right now.' },
      { status: 500 },
    );
  }

  if (dupRes.data?.length) {
    return NextResponse.json(
      {
        error: `An identical file ("${dupRes.data[0].title}") has already been submitted for this branch and semester.`,
      },
      { status: 409 },
    );
  }

  const resourceUuid = crypto.randomUUID();
  const safeCollege = sanitizeStorageSegment(ctx.college.code, 'college');
  const safeBranch = sanitizeStorageSegment(ctx.branch.code, 'branch');
  const baseFolder = `${safeCollege}/${safeBranch}/${ctx.userId}/${resourceUuid}`;
  const docObjectPath = `${baseFolder}/resource.${docValidation.file.extension}`;

  const docUpload = await uploadPrivateResourceObject(
    docObjectPath,
    docValidation.file.buffer,
    docValidation.file.mimeType,
    maxUploadMb,
  );

  if (!docUpload.ok) {
    return NextResponse.json({ error: docUpload.error }, { status: 500 });
  }

  let coverObjectPath: string | null = null;
  if (validatedCover && validatedCover.ok) {
    coverObjectPath = `${baseFolder}/cover.${validatedCover.file.extension}`;
    const coverUpload = await uploadPrivateResourceObject(
      coverObjectPath,
      validatedCover.file.buffer,
      validatedCover.file.mimeType,
      maxUploadMb,
    );
    if (!coverUpload.ok) {
      await removePrivateResourceObjects([docObjectPath]);
      return NextResponse.json({ error: coverUpload.error }, { status: 500 });
    }
  }

  const initialStatus = requireApproval ? 'pending_review' : 'approved';
  const baseInsertPayload = {
    id: resourceUuid,
    title: meta.title,
    description: meta.description,
    category_id: meta.categoryId,
    college_id: ctx.college.id,
    branch_id: ctx.branch.id,
    semester_id: semesterDbId,
    subject_name: meta.subjectName,
    unit_label: meta.unitLabel,
    resource_type: meta.resourceType,
    academic_year: meta.academicYear,
    academic_session: meta.academicSession,
    tags: meta.tags,
    file_path: docObjectPath,
    file_mime_type: docValidation.file.mimeType,
    file_size_bytes: docValidation.file.sizeBytes,
    file_sha256: docValidation.file.sha256,
    cover_image_path: coverObjectPath,
    is_college_wide: isAdminRole(ctx.profile.role) ? meta.isCollegeWide : false,
    uploader_id: ctx.userId,
    status: initialStatus,
  };

  let insertRes = await supabaseRestRequest<{ id: string }[]>('/resources', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    expectedErrorCodes: ['42703', 'PGRST204'],
    body: {
      ...baseInsertPayload,
      requested_allow_download: meta.allowDownload,
      allow_download: meta.allowDownload,
      requested_show_identity: meta.showIdentity,
      show_identity: meta.showIdentity,
    },
  });

  if (insertRes.error && (insertRes.code === '42703' || insertRes.code === 'PGRST204')) {
    if (!meta.allowDownload || !meta.showIdentity) {
      await removePrivateResourceObjects([docObjectPath, coverObjectPath ?? '']);
      return NextResponse.json(
        {
          error:
            'Database schema needs SQL migration 0010_security_bug_reports_and_controls.sql before preview-only or anonymous uploads can be stored securely.',
        },
        { status: 503 },
      );
    }

    insertRes = await supabaseRestRequest<{ id: string }[]>('/resources', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=representation',
      body: baseInsertPayload,
    });
  }

  if (insertRes.error || !insertRes.data?.length) {
    await removePrivateResourceObjects([docObjectPath, coverObjectPath ?? '']);
    return NextResponse.json(
      { error: insertRes.error || 'Could not save uploaded resource record.' },
      { status: 500 },
    );
  }

  const savedResourceId = insertRes.data[0].id;
  const clientMeta = extractRequestClientMeta(request);

  // Fire telemetry & pending review notification asynchronously without failing upload
  await Promise.allSettled([
    checkUploadBurstAndAlert({
      userId: ctx.userId,
      userName: ctx.profile.fullName,
      resourceId: savedResourceId,
      ipHash: clientMeta.ipHash,
      userAgent: clientMeta.userAgent,
    }),
    initialStatus === 'pending_review'
      ? sendAdminEmailAlert({
          kind: 'pending_resource',
          subject: `New Resource Pending Review: ${meta.title}`,
          headline: 'New Academic Resource Submitted for Moderation',
          summary: `${ctx.profile.fullName} uploaded "${meta.title}" and requested moderation review.`,
          ctaLabel: 'Review in Admin Center',
          ctaPath: '/admin/resources',
          fields: [
            { label: 'Resource Title', value: meta.title },
            { label: 'Subject', value: meta.subjectName },
            { label: 'Branch / Semester', value: `${ctx.branch.shortName} · Sem ${meta.semesterId}` },
            { label: 'Uploader (Admin View)', value: ctx.profile.fullName },
            {
              label: 'Download Permission',
              value: meta.allowDownload ? 'Allowed (Yes)' : 'Preview Only (No Download)',
            },
            {
              label: 'Identity Visibility',
              value: meta.showIdentity ? 'Public Attribution' : 'Anonymous Publicly',
            },
          ],
        })
      : Promise.resolve(),
  ]);

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/uploads');
  revalidatePath('/admin/resources');
  revalidatePath('/moderator');
  if (initialStatus === 'approved') {
    revalidatePath('/');
    revalidatePath('/resources');
  }

  return NextResponse.json(
    {
      success: true,
      resourceId: savedResourceId,
      status: initialStatus,
      allowDownload: meta.allowDownload,
      showIdentity: meta.showIdentity,
      message:
        initialStatus === 'approved'
          ? 'Resource uploaded and published directly.'
          : 'Resource uploaded successfully and submitted for moderation review. You will be notified once reviewed.',
    },
    { status: 201 },
  );
  } catch (err) {
    console.error('[BTech Corner /api/resources/upload Unhandled Error]', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error && process.env.NODE_ENV === 'development'
            ? `Resource upload failed: ${err.message}`
            : 'Unable to complete resource upload right now. Please try again.',
      },
      { status: 500 },
    );
  }
}
