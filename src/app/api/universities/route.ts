import { NextResponse } from 'next/server';
import { getUniversitiesList } from '@/lib/universities';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const data = await getUniversitiesList({
    state: searchParams.get('state') ?? undefined,
    q: searchParams.get('q') ?? undefined,
  });
  return NextResponse.json(data, {
    headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
  });
}
