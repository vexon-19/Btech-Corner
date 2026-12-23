import { NextResponse } from 'next/server';
import { isStaffRole } from '@/lib/admin-auth';
import { detectDocumentFormat } from '@/lib/document-format';
import { getResourceRawPaths } from '@/lib/resources';
import {
  checkUnauthorizedAccessAndAlert,
  extractRequestClientMeta,
  logResourceAccess,
  recordSecurityEvent,
} from '@/lib/security-monitor';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import {
  createPrivateResourceSignedUrl,
  downloadPrivateResourceObject,
} from '@/lib/supabase/storage';

export const dynamic = 'force-dynamic';

const MAX_PREVIEW_PARSE_BYTES = 20 * 1024 * 1024; // 20 MB server parse safety limit
const SIGNED_URL_TTL_SECONDS = 300;

const NO_STORE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, noarchive, nosnippet',
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: 'Invalid resource ID.' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const reqUrl = new URL(request.url);
    const clientMeta = extractRequestClientMeta(request);

    const ctx = await getAuthenticatedContext();
    if (!ctx) {
      await recordSecurityEvent({
        eventType: 'unauthorized_resource_access',
        severity: 'low',
        ipHash: clientMeta.ipHash,
        userAgent: clientMeta.userAgent,
        targetPath: reqUrl.pathname,
        summary: 'Blocked unauthenticated request to protected Study Hub preview endpoint',
        metadata: { reasonCode: 'AUTH_REQUIRED', mode: 'preview' },
      });
      return NextResponse.json(
        { error: 'Authentication required to preview Study Hub resources.', code: 'AUTH_REQUIRED' },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    const raw = await getResourceRawPaths(id);
    if (!raw) {
      return NextResponse.json(
        { error: 'Resource not found.' },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    const isOwner = Boolean(raw.uploaderId && ctx.userId === raw.uploaderId);
    const isStaff = isStaffRole(ctx.profile.role);

    if (ctx.profile.isSuspended && !isStaff) {
      await Promise.allSettled([
        logResourceAccess({
          resourceId: raw.id,
          userId: ctx.userId,
          accessMode: 'preview',
          outcome: 'denied',
          reasonCode: 'SUSPENDED_ACCOUNT',
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        }),
        checkUnauthorizedAccessAndAlert({
          resourceId: raw.id,
          userId: ctx.userId,
          reasonCode: 'SUSPENDED_ACCOUNT',
          targetPath: reqUrl.pathname,
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        }),
      ]);
      return NextResponse.json(
        { error: 'Suspended accounts cannot preview repository files.' },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }

    if (raw.status !== 'approved' && !isOwner && !isStaff) {
      await Promise.allSettled([
        logResourceAccess({
          resourceId: raw.id,
          userId: ctx.userId,
          accessMode: 'preview',
          outcome: 'denied',
          reasonCode: 'UNAPPROVED_RESOURCE',
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        }),
        checkUnauthorizedAccessAndAlert({
          resourceId: raw.id,
          userId: ctx.userId,
          reasonCode: 'UNAPPROVED_RESOURCE',
          targetPath: reqUrl.pathname,
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        }),
      ]);
      return NextResponse.json(
        { error: 'Not authorized to preview this resource.' },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }

    const canPreviewBranch =
      isOwner ||
      isStaff ||
      raw.isCollegeWide ||
      (Boolean(ctx.branch.id) && raw.branchId === ctx.branch.id);
    if (!canPreviewBranch) {
      await Promise.allSettled([
        logResourceAccess({
          resourceId: raw.id,
          userId: ctx.userId,
          accessMode: 'preview',
          outcome: 'denied',
          reasonCode: 'BRANCH_RESTRICTED',
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        }),
        checkUnauthorizedAccessAndAlert({
          resourceId: raw.id,
          userId: ctx.userId,
          reasonCode: 'BRANCH_RESTRICTED',
          targetPath: reqUrl.pathname,
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        }),
      ]);
      return NextResponse.json(
        {
          code: 'BRANCH_RESTRICTED',
          error: 'This resource is restricted to its assigned engineering branch.',
        },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }

    const detected = detectDocumentFormat(raw.fileMimeType, raw.filePath);

    // PDF & Images return a short-lived private signed URL (inline, native HTTP Range 206,
    // bypasses Vercel's 4.5 MB serverless response limit and X-Frame-Options issues).
    if (detected === 'pdf' || detected === 'image') {
      const fallbackUrl = `/api/resources/${raw.id}/file?mode=preview`;
      const signed = await createPrivateResourceSignedUrl(raw.filePath, SIGNED_URL_TTL_SECONDS);

      if (!signed.ok) {
        console.error(
          `[BTech Corner Preview Signed URL Error] ${JSON.stringify({
            resourceId: raw.id,
            format: detected,
            error: signed.error.slice(0, 200),
          })}`,
        );
      } else {
        await logResourceAccess({
          resourceId: raw.id,
          userId: ctx.userId,
          accessMode: 'preview',
          outcome: 'allowed',
          reasonCode: `PREVIEW_${detected.toUpperCase()}`,
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        });
      }

      return NextResponse.json(
        {
          kind: detected,
          previewUrl: signed.ok ? signed.signedUrl : fallbackUrl,
          fallbackUrl,
          signed: signed.ok,
          expiresInSeconds: signed.ok ? SIGNED_URL_TTL_SECONDS : undefined,
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    // Legacy binary Office formats (.ppt, .doc, .xls) do not load heavy parsers or binaries
    if (detected === 'ppt' || detected === 'doc' || detected === 'xls' || detected === 'unknown') {
      const legacyMeta =
        detected === 'ppt'
          ? { label: 'Legacy PowerPoint (.ppt)', modern: '.pptx' }
          : detected === 'doc'
            ? { label: 'Legacy Word Document (.doc)', modern: '.docx' }
            : detected === 'xls'
              ? { label: 'Legacy Excel Workbook (.xls)', modern: '.xlsx' }
              : null;

      await logResourceAccess({
        resourceId: raw.id,
        userId: ctx.userId,
        accessMode: 'preview',
        outcome: 'allowed',
        reasonCode: `PREVIEW_FALLBACK_${detected.toUpperCase()}`,
        ipHash: clientMeta.ipHash,
        userAgent: clientMeta.userAgent,
      });

      return NextResponse.json(
        legacyMeta
          ? {
              kind: 'unsupported_legacy',
              extension: detected,
              label: legacyMeta.label,
              message: `Inline rendering for legacy binary .${detected} files requires LibreOffice on the server (not available in this runtime). Documents are never uploaded to third-party conversion services. Re-save as ${legacyMeta.modern} for full slide/document preview${raw.allowDownload ? ', or download the original file to view offline.' : '.'}`,
            }
          : {
              kind: 'unsupported_legacy',
              extension: detected,
              label: 'Unsupported Preview Format',
              message:
                'Inline preview is not available for this file format. Private files are never sent to external third-party previewers.',
            },
        { headers: NO_STORE_HEADERS },
      );
    }

    if (raw.fileSizeBytes > MAX_PREVIEW_PARSE_BYTES) {
      return NextResponse.json(
        {
          error:
            'This file exceeds the 20 MB inline preview limit. Download the file when permitted to view it locally.',
          code: 'FILE_TOO_LARGE_FOR_PREVIEW',
        },
        { status: 413, headers: NO_STORE_HEADERS },
      );
    }

    const fileResult = await downloadPrivateResourceObject(raw.filePath);
    if (!fileResult.ok) {
      return NextResponse.json(
        {
          error: fileResult.error || 'Could not retrieve document from private storage.',
          code: 'STORAGE_OBJECT_NOT_FOUND',
          stage: 'storage_download',
        },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    const buffer = Buffer.from(await fileResult.data.arrayBuffer());

    try {
      // Dynamically import Office/HTML parsers only when needed so PDF/image previews never
      // pay the cold-start cost or risk parser-level crashes on serverless runtimes.
      const { buildDocumentPreviewPayload } = await import('@/lib/document-preview');
      const payload = await buildDocumentPreviewPayload({
        resourceId: raw.id,
        buffer,
        mimeType: raw.fileMimeType,
        filePath: raw.filePath,
        allowDownload: raw.allowDownload,
      });

      await logResourceAccess({
        resourceId: raw.id,
        userId: ctx.userId,
        accessMode: 'preview',
        outcome: 'allowed',
        reasonCode: `PREVIEW_${detected.toUpperCase()}`,
        ipHash: clientMeta.ipHash,
        userAgent: clientMeta.userAgent,
      });

      return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
    } catch (err) {
      const errorName = err instanceof Error ? err.name : 'Error';
      const message = err instanceof Error ? err.message : 'Preview generation failed.';
      if (message === 'FILE_TOO_LARGE_FOR_PREVIEW') {
        return NextResponse.json(
          {
            error:
              'This file exceeds the 20 MB inline preview limit. Download the file when permitted to view it locally.',
            code: 'FILE_TOO_LARGE_FOR_PREVIEW',
          },
          { status: 413, headers: NO_STORE_HEADERS },
        );
      }

      console.error(
        `[BTech Corner Preview Error] ${JSON.stringify({
          resourceId: raw.id,
          format: detected,
          stage: 'parser',
          errorName,
          message: message.slice(0, 240),
        })}`,
      );

      return NextResponse.json(
        {
          error: `Could not render .${detected} preview safely (${errorName}). The file may be corrupted or password-protected.`,
          code: 'PREVIEW_PARSE_FAILED',
          stage: 'parser',
        },
        { status: 422, headers: NO_STORE_HEADERS },
      );
    }
  } catch (err) {
    const errorName = err instanceof Error ? err.name : 'Error';
    console.error(
      `[BTech Corner Preview Route Error] ${JSON.stringify({
        stage: 'route_handler',
        errorName,
        message: err instanceof Error ? err.message.slice(0, 240) : 'Unknown error',
      })}`,
    );
    return NextResponse.json(
      {
        error: `Unexpected server error while preparing document preview (${errorName}).`,
        code: 'PREVIEW_SERVER_ERROR',
        stage: 'route_handler',
      },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
