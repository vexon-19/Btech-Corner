import { NextResponse } from 'next/server';
import { isAdminRole } from '@/lib/roles';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { downloadVerificationDocumentObject } from '@/lib/supabase/storage';

export const dynamic = 'force-dynamic';

/**
 * Strictly private endpoint: only the verification request owner or an authorized
 * Admin / Super Admin may download/preview uploaded verification documents.
 */
export async function GET(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const requestId = (searchParams.get('id') ?? '').trim();
  if (!requestId) {
    return NextResponse.json({ error: 'Verification request ID is required.' }, { status: 400 });
  }

  const res = await supabaseRestRequest<
    {
      id: string;
      user_id: string;
      document_path: string | null;
      document_name: string | null;
      document_mime_type: string | null;
    }[]
  >(
    `/verification_requests?id=eq.${encodeURIComponent(requestId)}&select=id,user_id,document_path,document_name,document_mime_type&limit=1`,
    { useServiceRole: true, expectedErrorCodes: ['42P01', 'PGRST205'] },
  );

  const row = res.data?.[0];
  if (!row || !row.document_path) {
    return NextResponse.json({ error: 'Verification document not found.' }, { status: 404 });
  }

  if (row.user_id !== ctx.userId && !isAdminRole(ctx.profile.role)) {
    return NextResponse.json(
      { error: 'Forbidden: verification documents are strictly private.' },
      { status: 403 },
    );
  }

  const downloaded = await downloadVerificationDocumentObject(row.document_path);
  if (!downloaded.ok) {
    return NextResponse.json({ error: 'Unable to retrieve stored document.' }, { status: 404 });
  }

  const buffer = await downloaded.data.arrayBuffer();
  const safeName = (row.document_name || 'verification-document').replace(/[^A-Za-z0-9._-]/g, '_');

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': row.document_mime_type || downloaded.data.type || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${safeName}"`,
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
