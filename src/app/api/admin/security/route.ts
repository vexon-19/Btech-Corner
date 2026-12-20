import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { getAdminSecurityBundle } from '@/lib/admin-data';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const bundle = await getAdminSecurityBundle();
  return NextResponse.json(bundle);
}
