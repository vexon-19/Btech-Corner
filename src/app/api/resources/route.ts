import { NextResponse } from 'next/server';
import { isStaffRole } from '@/lib/admin-auth';
import { queryLibraryResourcesPaginated } from '@/lib/resources';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { isUnverifiedCollegeSentinel } from '@/lib/universities';
import type { ResourceSortOption, UploadDateWindow } from '@/types/resources';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
  'X-Robots-Tag': 'noindex, noarchive, nosnippet',
};

export async function GET(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Authentication required to access Study Hub resources.', code: 'AUTH_REQUIRED' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  if (ctx.profile.isSuspended && !isStaffRole(ctx.profile.role)) {
    return NextResponse.json(
      { error: 'Suspended accounts cannot access Study Hub resources.', code: 'ACCOUNT_SUSPENDED' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const { searchParams } = new URL(request.url);
  const scopeParam = searchParams.get('scope');

  const sortParam = searchParams.get('sort');
  const sort: ResourceSortOption =
    sortParam === 'downloads' || sortParam === 'helpful' || sortParam === 'oldest'
      ? sortParam
      : 'latest';

  const dateParam = searchParams.get('dateWindow');
  const dateWindow: UploadDateWindow =
    dateParam === '7d' || dateParam === '30d' || dateParam === '90d' ? dateParam : 'all';

  const limitRaw = Number.parseInt(searchParams.get('limit') || '24', 10);
  const offsetRaw = Number.parseInt(searchParams.get('offset') || '0', 10);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(limitRaw, 60)) : 24;
  const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

  let resolvedCollegeId = searchParams.get('collegeId') ?? '';
  let resolvedUniversityId = searchParams.get('universityId') ?? '';

  // When scope=college, always derive college & university strictly from the live
  // authenticated Supabase profile so updates reflect automatically and cannot be spoofed.
  if (scopeParam === 'college') {
    const isCollegeUnverified = isUnverifiedCollegeSentinel(
      ctx.college.code,
      ctx.profile.collegeVerificationStatus,
    );
    const savedCollegeId = !isCollegeUnverified && ctx.college.id ? ctx.college.id : '';
    const savedUniversityId = ctx.profile.universityId || ctx.college.universityId || '';

    if (!savedCollegeId || !savedUniversityId) {
      return NextResponse.json(
        {
          resources: [],
          totalCount: 0,
          limit,
          offset,
          hasMore: false,
          error: null,
          code: 'INCOMPLETE_ACADEMIC_PROFILE',
        },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    resolvedCollegeId = savedCollegeId;
    resolvedUniversityId = savedUniversityId;
  } else if (scopeParam === 'all') {
    resolvedCollegeId = '';
    resolvedUniversityId = '';
  }

  const result = await queryLibraryResourcesPaginated(ctx, {
    q: searchParams.get('q') ?? '',
    collegeId: resolvedCollegeId,
    universityId: resolvedUniversityId,
    branchId: searchParams.get('branchId') ?? '',
    semesterId: searchParams.get('semesterId') ?? '',
    subject: searchParams.get('subject') ?? '',
    categoryId: searchParams.get('categoryId') ?? '',
    academicYear: searchParams.get('academicYear') ?? '',
    resourceType: searchParams.get('resourceType') ?? '',
    dateWindow,
    sort,
    limit,
    offset,
  });

  return NextResponse.json(
    {
      resources: result.items,
      totalCount: result.totalCount,
      limit: result.limit,
      offset: result.offset,
      hasMore: result.hasMore,
      error: result.error,
    },
    {
      status: result.error ? 500 : 200,
      headers: NO_STORE_HEADERS,
    },
  );
}
