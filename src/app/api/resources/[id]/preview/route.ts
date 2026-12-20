import { NextResponse } from 'next/server';
import { isStaffRole } from '@/lib/admin-auth';
import { buildDocumentPreviewPayload, detectDocumentFormat } from '@/lib/document-preview';
import { getResourceRawPaths } from '@/lib/resources';
import {
  checkUnauthorizedAccessAndAlert,
  extractRequestClientMeta,
  logResourceAccess,
  recordSecurityEvent,
} from '@/lib/security-monitor';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { downloadPrivateResourceObject } from '@/lib/supabase/storage';

export const dynamic = 'force-dynamic';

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

  const isOwner = ctx.userId === raw.uploaderId;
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

  const detected = detectDocumentFormat(raw.fileMimeType, raw.filePath);

  // PDF & Images stream directly from the protected /file?mode=preview route
  if (detected === 'pdf' || detected === 'image') {
    const payload = await buildDocumentPreviewPayload({
      resourceId: raw.id,
      buffer: Buffer.alloc(0),
      mimeType: raw.fileMimeType,
      filePath: raw.filePath,
      allowDownload: raw.allowDownload,
    });
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }

  // Legacy binary Office formats (.ppt, .doc, .xls) do not load huge binaries unnecessarily
  if (detected === 'ppt' || detected === 'doc' || detected === 'xls' || detected === 'unknown') {
    const payload = await buildDocumentPreviewPayload({
      resourceId: raw.id,
      buffer: Buffer.alloc(0),
      mimeType: raw.fileMimeType,
      filePath: raw.filePath,
      allowDownload: raw.allowDownload,
    });
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }

  const fileResult = await downloadPrivateResourceObject(raw.filePath);
  if (!fileResult.ok) {
    return NextResponse.json(
      { error: fileResult.error || 'Could not retrieve document from private storage.' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const buffer = Buffer.from(await fileResult.data.arrayBuffer());

  try {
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
        message: message.slice(0, 200),
      })}`,
    );

    return NextResponse.json(
      {
        error: `Could not render .${detected} preview safely. The file may be corrupted or password-protected.`,
        code: 'PREVIEW_PARSE_FAILED',
      },
      { status: 422, headers: NO_STORE_HEADERS },
    );
  }
}
