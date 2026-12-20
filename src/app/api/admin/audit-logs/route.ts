import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { getAdminAuditLogsData } from '@/lib/admin-data';

export async function GET(request: Request) {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const limitRaw = Number(searchParams.get('limit') || '200');
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 10), 500) : 200;

  const logs = await getAdminAuditLogsData(limit);
  return NextResponse.json({ logs });
}
