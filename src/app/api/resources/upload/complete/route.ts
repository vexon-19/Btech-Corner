import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { isAdminRole } from '@/lib/admin-auth';
import { sendAdminEmailAlert } from '@/lib/email';
import {
  MAX_DOCUMENT_BYTES,
  validateCoverBuffer,
  validateDocumentBuffer,
} from '@/lib/file-validation';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { checkUploadBurstAndAlert, extractRequestClientMeta } from '@/lib/security-monitor';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import {
  downloadPrivateResourceObject,
  removePrivateResourceObjects,
  sanitizeStorageSegment,
} from '@/lib/supabase/storage';
import { resourceMetadataSchema } from '@/lib/validations/resource';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DOC_EXT_REGEX = /^(pdf|pptx|ppt|docx|doc|xlsx|xls|txt|csv|png|jpg|jpeg|webp)$/;
const COVER_EXT_REGEX = /^(png|jpg|jpeg|webp)$/;

interface DbUploadPolicyRow {
  max_upload_mb?: number;
  require_resource_approval?: boolean;
}

interface CompleteUploadBody {
  resourceId?: string;
  docObjectPath?: string;
  docOriginalName?: string;
  coverObjectPath?: string | null;
  coverOriginalName?: string | null;
  metadata?: Record<string, unknown>;
}

export async function POST(request: Request) {
  let pendingCleanupPaths: string[] = [];
  let rowSaved = false;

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
    const limit = checkRateLimit(`upload-complete:${ctx.userId}:${ip}`, 20, 15 * 60 * 1000);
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

    let body: CompleteUploadBody;
    try {
      body = (await request.json()) as CompleteUploadBody;
    } catch {
      return NextResponse.json({ error: 'Invalid upload completion payload.' }, { status: 400 });
    }

    const resourceId = (body.resourceId || '').trim();
    const docObjectPath = (body.docObjectPath || '').trim();
    const coverObjectPath = body.coverObjectPath ? body.coverObjectPath.trim() : null;

    if (!UUID_REGEX.test(resourceId)) {
      return NextResponse.json({ error: 'Invalid upload resource ID.' }, { status: 400 });
    }

    const safeCollege = sanitizeStorageSegment(ctx.college.code, 'college');
    const safeBranch = sanitizeStorageSegment(ctx.branch.code, 'branch');
    const expectedBase = `${safeCollege}/${safeBranch}/${ctx.userId}/${resourceId}`;

    if (
      !docObjectPath.startsWith(`${expectedBase}/resource.`) ||
      docObjectPath.includes('..') ||
      !DOC_EXT_REGEX.test(docObjectPath.slice(`${expectedBase}/resource.`.length).toLowerCase())
    ) {
      return NextResponse.json(
        { error: 'Uploaded file path failed ownership verification.' },
        { status: 400 },
      );
    }

    if (
      coverObjectPath &&
      (!coverObjectPath.startsWith(`${expectedBase}/cover.`) ||
        coverObjectPath.includes('..') ||
        !COVER_EXT_REGEX.test(coverObjectPath.slice(`${expectedBase}/cover.`.length).toLowerCase()))
    ) {
      return NextResponse.json(
        { error: 'Uploaded cover path failed ownership verification.' },
        { status: 400 },
      );
    }

    // Prevent replay deletion of an already persisted resource row
    const existingRow = await supabaseRestRequest<{ id: string }[]>(
      `/resources?id=eq.${encodeURIComponent(resourceId)}&select=id&limit=1`,
      { useServiceRole: true },
    );
    if (!existingRow.error && existingRow.data?.length) {
      return NextResponse.json(
        { error: 'This resource upload has already been finalized.' },
        { status: 409 },
      );
    }

    pendingCleanupPaths = [docObjectPath, ...(coverObjectPath ? [coverObjectPath] : [])];

    let maxUploadMb = 25;
    let requireApproval = true;
    const policyRes = await supabaseRestRequest<DbUploadPolicyRow[]>(
      '/platform_settings?id=eq.1&select=max_upload_mb,require_resource_approval&limit=1',
      { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205', '42703'] },
    );
    if (!policyRes.error && policyRes.data?.[0]) {
      if (
        typeof policyRes.data[0].max_upload_mb === 'number' &&
        policyRes.data[0].max_upload_mb >= 1
      ) {
        maxUploadMb = Math.min(100, policyRes.data[0].max_upload_mb);
      }
      if (typeof policyRes.data[0].require_resource_approval === 'boolean') {
        requireApproval = policyRes.data[0].require_resource_approval;
      }
    }

    const maxBytes = maxUploadMb > 0 ? maxUploadMb * 1024 * 1024 : MAX_DOCUMENT_BYTES;

    const metadataParsed = resourceMetadataSchema.safeParse({
      title: body.metadata?.title,
      description: body.metadata?.description,
      categoryId: body.metadata?.categoryId,
      academicYear: body.metadata?.academicYear,
      semesterId: body.metadata?.semesterId,
      subjectName: body.metadata?.subjectName,
      unitLabel: body.metadata?.unitLabel ?? '',
      resourceType: body.metadata?.resourceType,
      academicSession: body.metadata?.academicSession,
      tags: body.metadata?.tags ?? '',
      isCollegeWide: body.metadata?.isCollegeWide === true || body.metadata?.isCollegeWide === 'true',
      allowDownload: body.metadata?.allowDownload,
      showIdentity: body.metadata?.showIdentity,
    });

    if (!metadataParsed.success) {
      await removePrivateResourceObjects(pendingCleanupPaths);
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
      await removePrivateResourceObjects(pendingCleanupPaths);
      console.error('[BTech Corner /api/resources/upload/complete Metadata Error]', {
        categoryError: catRes.error,
        semesterError: semRes.error,
      });
      return NextResponse.json(
        { error: 'Unable to validate resource category or semester right now.' },
        { status: 500 },
      );
    }

    const semesterDbId = semRes.data?.[0]?.id;
    if (!catRes.data?.length || !semesterDbId) {
      await removePrivateResourceObjects(pendingCleanupPaths);
      return NextResponse.json(
        { error: 'Selected resource category or semester is invalid.' },
        { status: 400 },
      );
    }

    // Download directly from private Storage server-side to verify magic bytes, size, and SHA-256
    const docDownload = await downloadPrivateResourceObject(docObjectPath);
    if (!docDownload.ok) {
      console.error('[BTech Corner /api/resources/upload/complete Storage Read Error]', {
        path: docObjectPath,
        error: docDownload.error,
      });
      return NextResponse.json(
        {
          error:
            'Uploaded file could not be confirmed in private storage. Please retry the upload.',
        },
        { status: 400 },
      );
    }

    const docBuffer = Buffer.from(await docDownload.data.arrayBuffer());
    const docExt = docObjectPath.slice(docObjectPath.lastIndexOf('.') + 1).toLowerCase();
    const docValidation = validateDocumentBuffer(
      docBuffer,
      body.docOriginalName || `resource.${docExt}`,
      maxBytes,
    );
    if (!docValidation.ok) {
      await removePrivateResourceObjects(pendingCleanupPaths);
      return NextResponse.json({ error: docValidation.error }, { status: 400 });
    }

    if (coverObjectPath) {
      const coverDownload = await downloadPrivateResourceObject(coverObjectPath);
      if (!coverDownload.ok) {
        await removePrivateResourceObjects(pendingCleanupPaths);
        return NextResponse.json(
          { error: 'Uploaded cover image could not be confirmed in storage. Please retry.' },
          { status: 400 },
        );
      }
      const coverBuffer = Buffer.from(await coverDownload.data.arrayBuffer());
      const coverExt = coverObjectPath.slice(coverObjectPath.lastIndexOf('.') + 1).toLowerCase();
      const coverValidation = validateCoverBuffer(
        coverBuffer,
        body.coverOriginalName || `cover.${coverExt}`,
      );
      if (!coverValidation.ok) {
        await removePrivateResourceObjects(pendingCleanupPaths);
        return NextResponse.json({ error: coverValidation.error }, { status: 400 });
      }
    }

    // Duplicate detection within same college + branch + semester
    const dupRes = await supabaseRestRequest<{ id: string; title: string }[]>(
      `/resources?college_id=eq.${encodeURIComponent(ctx.college.id)}&branch_id=eq.${encodeURIComponent(ctx.branch.id)}&semester_id=eq.${semesterDbId}&file_sha256=eq.${encodeURIComponent(docValidation.file.sha256)}&status=neq.rejected&select=id,title`,
      { useServiceRole: true },
    );

    if (dupRes.error) {
      await removePrivateResourceObjects(pendingCleanupPaths);
      console.error('[BTech Corner /api/resources/upload/complete Duplicate Check Error]', {
        error: dupRes.error,
        code: dupRes.code,
      });
      return NextResponse.json(
        { error: 'Could not verify duplicate resource status right now.' },
        { status: 500 },
      );
    }

    if (dupRes.data?.length) {
      await removePrivateResourceObjects(pendingCleanupPaths);
      return NextResponse.json(
        {
          error: `An identical file ("${dupRes.data[0].title}") has already been submitted for this branch and semester.`,
        },
        { status: 409 },
      );
    }

    const initialStatus = requireApproval ? 'pending_review' : 'approved';
    const baseInsertPayload = {
      id: resourceId,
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
        await removePrivateResourceObjects(pendingCleanupPaths);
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
      await removePrivateResourceObjects(pendingCleanupPaths);
      console.error('[BTech Corner /api/resources/upload/complete DB Insert Error]', {
        error: insertRes.error,
        code: insertRes.code,
        details: insertRes.details,
      });
      return NextResponse.json(
        { error: insertRes.error || 'Could not save uploaded resource record.' },
        { status: 500 },
      );
    }

    rowSaved = true;
    const savedResourceId = insertRes.data[0].id;
    const clientMeta = extractRequestClientMeta(request);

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
              {
                label: 'Branch / Semester',
                value: `${ctx.branch.shortName} · Sem ${meta.semesterId}`,
              },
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
    if (!rowSaved && pendingCleanupPaths.length > 0) {
      await removePrivateResourceObjects(pendingCleanupPaths).catch(() => {});
    }
    console.error('[BTech Corner /api/resources/upload/complete Unhandled Error]', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error && process.env.NODE_ENV === 'development'
            ? `Upload finalization failed: ${err.message}`
            : 'Unable to finalize resource upload right now. Please try again.',
      },
      { status: 500 },
    );
  }
}
