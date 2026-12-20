import { NextResponse } from 'next/server';
import { requireAdminApiContext } from '@/lib/admin-auth';
import { getAdminAnalyticsData } from '@/lib/admin-data';
import type { AdminDateRange } from '@/types/admin';

const VALID_RANGES: AdminDateRange[] = ['today', '7d', '30d', '90d', 'all'];

export async function GET(request: Request) {
  const auth = await requireAdminApiContext();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const rawRange = searchParams.get('range') as AdminDateRange | null;
  const range: AdminDateRange = rawRange && VALID_RANGES.includes(rawRange) ? rawRange : '30d';

  const bundle = await getAdminAnalyticsData(range);
  return NextResponse.json(bundle, {
    headers: { 'Cache-Control': 'private, no-store, no-cache, must-revalidate' },
  });
}
