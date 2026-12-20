import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { getAdminBugReportsData } from '@/lib/admin-data';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const data = await getAdminBugReportsData();
  return NextResponse.json(data);
}
