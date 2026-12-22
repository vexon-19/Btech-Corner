import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  MAX_DOCUMENT_BYTES,
  validateCoverMetadata,
  validateDocumentMetadata,
} from '@/lib/file-validation';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import {
  createPrivateResourceSignedUploadUrl,
  sanitizeStorageSegment,
} from '@/lib/supabase/storage';
import { resourceMetadataSchema } from '@/lib/validations/resource';

interface DbUploadPolicyRow {
  max_upload_mb?: number;
  require_resource_approval?: boolean;
}

interface InitUploadBody {
  metadata?: Record<string, unknown>;
  file?: { name?: string; size?: number; type?: string };
  coverImage?: { name?: string; size?: number; type?: string } | null;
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
    const limit = checkRateLimit(`upload:${ctx.userId}:${ip}`, 15, 15 * 60 * 1000);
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

    let body: InitUploadBody;
    try {
      body = (await request.json()) as InitUploadBody;
    } catch {
      return NextResponse.json({ error: 'Invalid upload initialization payload.' }, { status: 400 });
    }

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
    const docCheck = validateDocumentMetadata(
      {
        name: body.file?.name || '',
        size: Number(body.file?.size || 0),
        type: body.file?.type || '',
      },
      maxBytes,
    );
    if (!docCheck.ok) {
      return NextResponse.json({ error: docCheck.error }, { status: 400 });
    }

    let coverCheck: ReturnType<typeof validateCoverMetadata> | null = null;
    if (body.coverImage && Number(body.coverImage.size || 0) > 0) {
      coverCheck = validateCoverMetadata({
        name: body.coverImage.name || '',
        size: Number(body.coverImage.size || 0),
        type: body.coverImage.type || '',
      });
      if (!coverCheck.ok) {
        return NextResponse.json({ error: coverCheck.error }, { status: 400 });
      }
    }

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
      console.error('[BTech Corner /api/resources/upload/init Metadata Error]', {
        categoryError: catRes.error,
        semesterError: semRes.error,
      });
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
    if (!semRes.data?.length) {
      return NextResponse.json({ error: 'Selected semester is invalid.' }, { status: 400 });
    }

    const resourceUuid = crypto.randomUUID();
    const safeCollege = sanitizeStorageSegment(ctx.college.code, 'college');
    const safeBranch = sanitizeStorageSegment(ctx.branch.code, 'branch');
    const baseFolder = `${safeCollege}/${safeBranch}/${ctx.userId}/${resourceUuid}`;
    const docObjectPath = `${baseFolder}/resource.${docCheck.meta.extension}`;

    const docSigned = await createPrivateResourceSignedUploadUrl(docObjectPath, maxUploadMb);
    if (!docSigned.ok) {
      console.error('[BTech Corner /api/resources/upload/init Signed URL Error]', {
        error: docSigned.error,
        path: docObjectPath,
      });
      return NextResponse.json({ error: docSigned.error }, { status: 500 });
    }

    let coverObjectPath: string | null = null;
    let coverSignedUrl: string | null = null;
    let coverMimeType: string | null = null;

    if (coverCheck && coverCheck.ok) {
      coverObjectPath = `${baseFolder}/cover.${coverCheck.meta.extension}`;
      coverMimeType = coverCheck.meta.mimeType;
      const coverSigned = await createPrivateResourceSignedUploadUrl(coverObjectPath, maxUploadMb);
      if (!coverSigned.ok) {
        console.error('[BTech Corner /api/resources/upload/init Cover Signed URL Error]', {
          error: coverSigned.error,
          path: coverObjectPath,
        });
        return NextResponse.json({ error: coverSigned.error }, { status: 500 });
      }
      coverSignedUrl = coverSigned.signedUrl;
    }

    return NextResponse.json({
      success: true,
      resourceId: resourceUuid,
      docObjectPath: docSigned.path,
      docSignedUrl: docSigned.signedUrl,
      docMimeType: docCheck.meta.mimeType,
      coverObjectPath,
      coverSignedUrl,
      coverMimeType,
      maxUploadMb,
      requireApproval,
    });
  } catch (err) {
    console.error('[BTech Corner /api/resources/upload/init Unhandled Error]', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error && process.env.NODE_ENV === 'development'
            ? `Upload initialization failed: ${err.message}`
            : 'Unable to initialize resource upload right now. Please try again.',
      },
      { status: 500 },
    );
  }
}
