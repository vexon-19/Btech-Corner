import { NextResponse } from 'next/server';
import { getPublicContributorsLeaderboard } from '@/lib/contributors';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import type { LeaderboardSortOption } from '@/types/community';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
};

export async function GET(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Authentication required to view contributor rankings.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const { searchParams } = new URL(request.url);
  const sortParam = searchParams.get('sort');
  const sort: LeaderboardSortOption =
    sortParam === 'votes' || sortParam === 'downloads' ? sortParam : 'approved';

  const limitRaw = Number(searchParams.get('limit') || '60');
  const limit = Number.isFinite(limitRaw) ? limitRaw : 60;

  const contributors = await getPublicContributorsLeaderboard({
    branchId: searchParams.get('branchId') ?? '',
    q: searchParams.get('q') ?? '',
    sort,
    limit,
  });

  return NextResponse.json({ contributors }, { headers: NO_STORE_HEADERS });
}
