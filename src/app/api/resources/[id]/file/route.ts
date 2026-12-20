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
import { downloadPrivateResourceObject } from '@/lib/supabase/storage';

const NO_STORE_FILE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, noarchive, nosnippet',
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
};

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
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid resource ID.' }, { status: 400 });
  }

  const reqUrl = new URL(request.url);
  const modeParam = reqUrl.searchParams.get('mode') || 'preview';
  const mode = modeParam === 'download' ? 'download' : modeParam === 'cover' ? 'cover' : 'preview';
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

  const isOwner = ctx.userId === raw.uploaderId;
  const isStaff = isStaffRole(ctx.profile.role);

  if (ctx?.profile.isSuspended && !isStaff) {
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
      { status: 403 },
    );
  }

  // Unapproved files never leak publicly or to non-owners
  if (raw.status !== 'approved' && !isOwner && !isStaff) {
    if (mode !== 'cover') {
      await Promise.allSettled([
        logResourceAccess({
          resourceId: raw.id,
          userId: ctx?.userId ?? null,
          accessMode: mode === 'download' ? 'download' : 'preview',
          outcome: 'denied',
          reasonCode: 'UNAPPROVED_RESOURCE',
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        }),
        checkUnauthorizedAccessAndAlert({
          resourceId: raw.id,
          userId: ctx?.userId ?? null,
          reasonCode: 'UNAPPROVED_RESOURCE',
          targetPath: reqUrl.pathname + reqUrl.search,
          ipHash: clientMeta.ipHash,
          userAgent: clientMeta.userAgent,
        }),
      ]);
    }
    return NextResponse.json({ error: 'Not authorized to access this file.' }, { status: 403 });
  }

  // Server-side download permission enforcement: block direct download requests
  if (mode === 'download' && !raw.allowDownload) {
    await Promise.allSettled([
      logResourceAccess({
        resourceId: raw.id,
        userId: ctx?.userId ?? null,
        accessMode: 'download',
        outcome: 'denied',
        reasonCode: 'DOWNLOAD_DISABLED_BY_POLICY',
        ipHash: clientMeta.ipHash,
        userAgent: clientMeta.userAgent,
      }),
      checkUnauthorizedAccessAndAlert({
        resourceId: raw.id,
        userId: ctx?.userId ?? null,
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
      { status: 403 },
    );
  }

  if (mode === 'cover') {
    if (!raw.coverImagePath) {
      return NextResponse.json({ error: 'No cover image attached.' }, { status: 404 });
    }
    const coverBlob = await downloadPrivateResourceObject(raw.coverImagePath);
    if (!coverBlob.ok) {
      return NextResponse.json({ error: coverBlob.error }, { status: 404 });
    }
    const buffer = await coverBlob.data.arrayBuffer();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': coverBlob.data.type || 'image/jpeg',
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
      userId: ctx?.userId ?? null,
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
      { status: 403 },
    );
  }

  const fileResult = await downloadPrivateResourceObject(raw.filePath);
  if (!fileResult.ok) {
    return NextResponse.json({ error: fileResult.error }, { status: 404 });
  }

  if (isSupabaseAdminConfigured()) {
    await Promise.allSettled([
      logResourceAccess({
        resourceId: raw.id,
        userId: ctx?.userId ?? null,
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
              user_id: ctx?.userId ?? null,
            },
          })
        : Promise.resolve(),
    ]);
  }

  const fileBuffer = await fileResult.data.arrayBuffer();
  const filename = sanitizeDownloadFilename(raw.title, raw.fileMimeType, raw.filePath);
  const disposition = mode === 'download' ? 'attachment' : 'inline';

  return new NextResponse(fileBuffer, {
    status: 200,
    headers: {
      'Content-Type': raw.fileMimeType,
      'Content-Disposition': `${disposition}; filename="${filename}"`,
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, noarchive, nosnippet',
      'Cache-Control': 'private, no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
    },
  });
}
