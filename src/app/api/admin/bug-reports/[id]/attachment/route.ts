import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { downloadBugAttachmentObject } from '@/lib/supabase/storage';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid bug report ID.' }, { status: 400 });
  }

  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const res = await supabaseRestRequest<
    { attachment_path: string | null; attachment_name: string | null; attachment_mime: string | null }[]
  >(
    `/bug_reports?id=eq.${encodeURIComponent(id)}&select=attachment_path,attachment_name,attachment_mime&limit=1`,
    { useServiceRole: true },
  );

  const row = res.data?.[0];
  if (!row?.attachment_path) {
    return NextResponse.json({ error: 'No attachment found for this bug report.' }, { status: 404 });
  }

  const downloaded = await downloadBugAttachmentObject(row.attachment_path);
  if (!downloaded.ok) {
    return NextResponse.json({ error: downloaded.error }, { status: 404 });
  }

  const SAFE_INLINE_MIMES = new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
    'application/pdf',
    'text/plain',
    'video/mp4',
    'video/webm',
  ]);
  const normalizedMime = (row.attachment_mime || '').split(';')[0]?.trim().toLowerCase() || 'application/octet-stream';
  const safeToInline = SAFE_INLINE_MIMES.has(normalizedMime);
  const { searchParams } = new URL(request.url);
  const disposition =
    searchParams.get('download') === '1' || !safeToInline ? 'attachment' : 'inline';
  const filename = (row.attachment_name || 'bug-attachment').replace(/[^a-zA-Z0-9._-]/g, '_');
  const buf = await downloaded.data.arrayBuffer();

  return new NextResponse(buf, {
    status: 200,
    headers: {
      'Content-Type': safeToInline ? normalizedMime : 'application/octet-stream',
      'Content-Disposition': `${disposition}; filename="${filename}"`,
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; sandbox",
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, noarchive, nosnippet',
      'Cache-Control': 'private, no-store',
    },
  });
}
