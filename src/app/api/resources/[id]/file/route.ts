import { NextResponse } from 'next/server';
import { isStaffRole } from '@/lib/admin-auth';
import { getResourceRawPaths } from '@/lib/resources';
import {
  checkUnauthorizedAccessAndAlert,
  extractRequestClientMeta,
  logResourceAccess,
  recordSecurityEvent,
} from '@/lib/security-monitor';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import {
  createPrivateResourceSignedUrl,
  downloadPrivateResourceObject,
} from '@/lib/supabase/storage';

export const dynamic = 'force-dynamic';

const NO_STORE_FILE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, noarchive, nosnippet',
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
};

const PREVIEW_FRAME_HEADERS = {
  'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': "frame-ancestors 'self'",
};

// Stay safely below Vercel's 4.5 MB serverless response payload ceiling.
// Larger files redirect (302) to a short-lived private Supabase Storage signed URL
// which natively serves HTTP Range (206 Partial Content) without hitting Vercel's limit.
const VERCEL_SAFE_INLINE_BYTES = Math.floor(3.5 * 1024 * 1024);
const SIGNED_URL_TTL_SECONDS = 180;

function parseByteRange(
  rangeHeader: string | null,
  totalBytes: number,
): { kind: 'none' } | { kind: 'invalid' } | { kind: 'partial'; start: number; end: number } {
  if (!rangeHeader) return { kind: 'none' };
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return { kind: 'invalid' };
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return { kind: 'invalid' };

  if (!rawStart && rawEnd) {
    const suffix = Number.parseInt(rawEnd, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return { kind: 'invalid' };
    const start = Math.max(0, totalBytes - suffix);
    return { kind: 'partial', start, end: totalBytes - 1 };
  }

  const start = Number.parseInt(rawStart, 10);
  const end = rawEnd ? Number.parseInt(rawEnd, 10) : totalBytes - 1;
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= totalBytes ||
    end < start
  ) {
    return { kind: 'invalid' };
  }

  return { kind: 'partial', start, end: Math.min(end, totalBytes - 1) };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const OFFICE_RAW_STREAM_BLOCKED_MIMES = new Set([
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

function sanitizeDownloadFilename(title: string, mimeType: string, filePath?: string): string {
  const extMap: Record<string, string> = {
    'application/pdf': 'pdf',
    'application/vnd.ms-powerpoint': 'ppt',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
    'application/msword': 'doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.ms-excel': 'xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'text/plain': 'txt',
    'text/csv': 'csv',
    'application/csv': 'csv',
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
  };
  const pathExt = filePath?.toLowerCase().split('.').pop();
  const safePathExt =
    pathExt && /^[a-z0-9]{2,5}$/.test(pathExt) ? pathExt : undefined;
  const ext = extMap[mimeType] || safePathExt || 'bin';
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'btech-corner-resource'}.${ext}`;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: 'Invalid resource ID.' },
        { status: 400, headers: NO_STORE_FILE_HEADERS },
      );
    }

    const reqUrl = new URL(request.url);
    const modeParam = reqUrl.searchParams.get('mode') || 'preview';
    const mode = modeParam === 'download' ? 'download' : modeParam === 'cover' ? 'cover' : 'preview';
    const frameHeaders = mode === 'preview' ? PREVIEW_FRAME_HEADERS : {};
    const clientMeta = extractRequestClientMeta(request);

    const ctx = await getAuthenticatedContext();
    if (!ctx) {
      await recordSecurityEvent({
        eventType: 'unauthorized_resource_access',
        severity: 'low',
        ipHash: clientMeta.ipHash,
        userAgent: clientMeta.userAgent,
        targetPath: reqUrl.pathname + reqUrl.search,
        summary: 'Blocked unauthenticated request to protected Study Hub file endpoint',
        metadata: { reasonCode: 'AUTH_REQUIRED', mode },
      });
      return NextResponse.json(
        { error: 'Authentication required to access Study Hub files.', code: 'AUTH_REQUIRED' },
        { status: 401, headers: NO_STORE_FILE_HEADERS },
      );
    }

    const raw = await getResourceRawPaths(id);
    if (!raw) {
      return NextResponse.json(
        { error: 'Resource file not found.' },
        { status: 404, headers: NO_STORE_FILE_HEADERS },
      );
    }

    const isOwner = Boolean(raw.uploaderId && ctx.userId === raw.uploaderId);
    const isStaff = isStaffRole(ctx.profile.role);

    if (ctx.profile.isSuspended && !isStaff) {
      if (mode !== 'cover') {
        await Promise.allSettled([
          logResourceAccess({
            resourceId: raw.id,
            userId: ctx.userId,
            accessMode: mode === 'download' ? 'download' : 'preview',
            outcome: 'denied',
            reasonCode: 'SUSPENDED_ACCOUNT',
            ipHash: clientMeta.ipHash,
            userAgent: clientMeta.userAgent,
          }),
          checkUnauthorizedAccessAndAlert({
            resourceId: raw.id,
            userId: ctx.userId,
            reasonCode: 'SUSPENDED_ACCOUNT',
            targetPath: reqUrl.pathname + reqUrl.search,
            ipHash: clientMeta.ipHash,
            userAgent: clientMeta.userAgent,
          }),
        ]);
      }
      return NextResponse.json(
        { error: 'Suspended accounts cannot access repository files.' },
        { status: 403, headers: NO_STORE_FILE_HEADERS },
      );
    }

    // Unapproved files never leak publicly or to non-owners
    if (raw.status !== 'approved' && !isOwner && !isStaff) {
      if (mode !== 'cover') {
        await Promise.allSettled([
          logResourceAccess({
            resourceId: raw.id,
            userId: ctx.userId,
            accessMode: mode === 'download' ? 'download' : 'preview',
            outcome: 'denied',
            reasonCode: 'UNAPPROVED_RESOURCE',
            ipHash: clientMeta.ipHash,
            userAgent: clientMeta.userAgent,
          }),
          checkUnauthorizedAccessAndAlert({
            resourceId: raw.id,
            userId: ctx.userId,
            reasonCode: 'UNAPPROVED_RESOURCE',
            targetPath: reqUrl.pathname + reqUrl.search,
            ipHash: clientMeta.ipHash,
            userAgent: clientMeta.userAgent,
          }),
        ]);
      }
      return NextResponse.json(
        { error: 'Not authorized to access this file.' },
        { status: 403, headers: NO_STORE_FILE_HEADERS },
      );
    }

    // Enforce branch-level visibility for non-owner, non-staff students
    const canAccessBranch =
      isOwner ||
      isStaff ||
      raw.isCollegeWide ||
      (Boolean(ctx.branch.id) && raw.branchId === ctx.branch.id);
    if (!canAccessBranch) {
      if (mode !== 'cover') {
        await Promise.allSettled([
          logResourceAccess({
            resourceId: raw.id,
            userId: ctx.userId,
            accessMode: mode === 'download' ? 'download' : 'preview',
            outcome: 'denied',
            reasonCode: 'BRANCH_RESTRICTED',
            ipHash: clientMeta.ipHash,
            userAgent: clientMeta.userAgent,
          }),
          checkUnauthorizedAccessAndAlert({
            resourceId: raw.id,
            userId: ctx.userId,
            reasonCode: 'BRANCH_RESTRICTED',
            targetPath: reqUrl.pathname + reqUrl.search,
            ipHash: clientMeta.ipHash,
            userAgent: clientMeta.userAgent,
          }),
        ]);
      }
      return NextResponse.json(
        {
          code: 'BRANCH_RESTRICTED',
          error: 'This resource is restricted to its assigned engineering branch.',
        },
        { status: 403, headers: NO_STORE_FILE_HEADERS },
      );
    }

    // Server-side download permission enforcement: block direct download requests
    if (mode === 'download' && !raw.allowDownload) {
      await Promise.allSettled([
        logResourceAccess({
          resourceId: raw.id,
          userId: ctx.userId,
          accessMode: 'download',
          outcome: 'denied',
          reasonCode: 'DOWNLOAD_DISABLED_BY_POLICY',
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        }),
        checkUnauthorizedAccessAndAlert({
          resourceId: raw.id,
          userId: ctx.userId,
          reasonCode: 'DOWNLOAD_DISABLED_BY_POLICY',
          targetPath: reqUrl.pathname + reqUrl.search,
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        }),
      ]);

      return NextResponse.json(
        {
          code: 'DOWNLOAD_DISABLED',
          error:
            'Downloads are disabled for this resource. Use the in-platform preview viewer instead.',
        },
        { status: 403, headers: NO_STORE_FILE_HEADERS },
      );
    }

    if (mode === 'cover') {
      if (!raw.coverImagePath) {
        return NextResponse.json(
          { error: 'No cover image attached.' },
          { status: 404, headers: NO_STORE_FILE_HEADERS },
        );
      }
      const coverBlob = await downloadPrivateResourceObject(raw.coverImagePath);
      if (!coverBlob.ok) {
        return NextResponse.json(
          { error: coverBlob.error },
          { status: 404, headers: NO_STORE_FILE_HEADERS },
        );
      }
      if (coverBlob.data.size > VERCEL_SAFE_INLINE_BYTES) {
        const signedCover = await createPrivateResourceSignedUrl(
          raw.coverImagePath,
          SIGNED_URL_TTL_SECONDS,
        );
        if (signedCover.ok) {
          return NextResponse.redirect(signedCover.signedUrl, {
            status: 302,
            headers: NO_STORE_FILE_HEADERS,
          });
        }
      }
      const buffer = await coverBlob.data.arrayBuffer();
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': coverBlob.data.type || 'image/jpeg',
          'Content-Length': String(buffer.byteLength),
          ...NO_STORE_FILE_HEADERS,
        },
      });
    }

    // Prevent browser auto-saving raw Office binaries when preview-only mode is active
    if (
      mode === 'preview' &&
      !raw.allowDownload &&
      OFFICE_RAW_STREAM_BLOCKED_MIMES.has(raw.fileMimeType) &&
      !isStaff
    ) {
      await logResourceAccess({
        resourceId: raw.id,
        userId: ctx.userId,
        accessMode: 'preview',
        outcome: 'denied',
        reasonCode: 'OFFICE_RAW_STREAM_BLOCKED_IN_PREVIEW_ONLY',
        ipHash: clientMeta.ipHash,
        userAgent: clientMeta.userAgent,
      });
      return NextResponse.json(
        {
          code: 'PREVIEW_ONLY_USE_SERVER_VIEWER',
          error:
            'Direct file streaming for Office documents is disabled while downloads are off. Use the in-platform preview viewer instead.',
        },
        { status: 403, headers: NO_STORE_FILE_HEADERS },
      );
    }

    const rangeHeader = request.headers.get('range');
    const isInitialRequest = !rangeHeader || /^bytes=0-/i.test(rangeHeader.trim());
    const filename = sanitizeDownloadFilename(raw.title, raw.fileMimeType, raw.filePath);

    const recordAllowedAccess = async () => {
      if (!isInitialRequest || !isSupabaseAdminConfigured()) return;
      await Promise.allSettled([
        logResourceAccess({
          resourceId: raw.id,
          userId: ctx.userId,
          accessMode: mode,
          outcome: 'allowed',
          reasonCode: 'OK',
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        }),
        mode === 'download' && raw.status === 'approved'
          ? supabaseRestRequest('/downloads', {
              method: 'POST',
              useServiceRole: true,
              prefer: 'return=minimal',
              body: {
                resource_id: raw.id,
                user_id: ctx.userId,
              },
            })
          : Promise.resolve(),
      ]);
    };

    const redirectToSignedUrl = async (): Promise<NextResponse | null> => {
      const signed = await createPrivateResourceSignedUrl(
        raw.filePath,
        SIGNED_URL_TTL_SECONDS,
        mode === 'download' ? filename : undefined,
      );
      if (!signed.ok) {
        console.error(
          `[BTech Corner File Signed URL Error] ${JSON.stringify({
            resourceId: raw.id,
            mode,
            error: signed.error.slice(0, 200),
          })}`,
        );
        return null;
      }
      await recordAllowedAccess();
      return NextResponse.redirect(signed.signedUrl, {
        status: 302,
        headers: {
          ...NO_STORE_FILE_HEADERS,
          ...frameHeaders,
        },
      });
    };

    // Bypass Vercel's 4.5 MB serverless response ceiling cleanly for larger files
    // using a short-lived private signed URL (native HTTP Range 206 support).
    if (raw.fileSizeBytes > VERCEL_SAFE_INLINE_BYTES) {
      const redirected = await redirectToSignedUrl();
      if (redirected) return redirected;
      return NextResponse.json(
        {
          error: 'Could not generate a secure streaming URL for this large file. Please retry.',
          code: 'SIGNED_URL_FAILED',
        },
        { status: 502, headers: NO_STORE_FILE_HEADERS },
      );
    }

    const fileResult = await downloadPrivateResourceObject(raw.filePath);
    if (!fileResult.ok) {
      return NextResponse.json(
        { error: fileResult.error },
        { status: 404, headers: NO_STORE_FILE_HEADERS },
      );
    }

    // Double-check actual object size in case stored metadata was stale or missing
    if (fileResult.data.size > VERCEL_SAFE_INLINE_BYTES) {
      const redirected = await redirectToSignedUrl();
      if (redirected) return redirected;
      return NextResponse.json(
        {
          error: 'Could not generate a secure streaming URL for this large file. Please retry.',
          code: 'SIGNED_URL_FAILED',
        },
        { status: 502, headers: NO_STORE_FILE_HEADERS },
      );
    }

    await recordAllowedAccess();

    const fileBytes = new Uint8Array(await fileResult.data.arrayBuffer());
    const totalBytes = fileBytes.byteLength;
    const disposition = mode === 'download' ? 'attachment' : 'inline';
    const range = parseByteRange(rangeHeader, totalBytes);

    if (range.kind === 'invalid') {
      return new NextResponse(null, {
        status: 416,
        headers: {
          'Content-Range': `bytes */${totalBytes}`,
          'Accept-Ranges': 'bytes',
          ...NO_STORE_FILE_HEADERS,
          ...frameHeaders,
        },
      });
    }

    if (range.kind === 'partial') {
      const chunk = fileBytes.subarray(range.start, range.end + 1);
      return new NextResponse(chunk, {
        status: 206,
        headers: {
          'Content-Type': raw.fileMimeType,
          'Content-Disposition': `${disposition}; filename="${filename}"`,
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes ${range.start}-${range.end}/${totalBytes}`,
          'Content-Length': String(chunk.byteLength),
          ...NO_STORE_FILE_HEADERS,
          ...frameHeaders,
        },
      });
    }

    return new NextResponse(fileBytes, {
      status: 200,
      headers: {
        'Content-Type': raw.fileMimeType,
        'Content-Disposition': `${disposition}; filename="${filename}"`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(totalBytes),
        ...NO_STORE_FILE_HEADERS,
        ...frameHeaders,
      },
    });
  } catch (err) {
    console.error(
      `[BTech Corner File Endpoint Error] ${JSON.stringify({
        message: err instanceof Error ? err.message.slice(0, 240) : 'Unknown error',
      })}`,
    );
    return NextResponse.json(
      { error: 'Unexpected error while loading resource file.', code: 'FILE_STREAM_ERROR' },
      { status: 500, headers: NO_STORE_FILE_HEADERS },
    );
  }
}
