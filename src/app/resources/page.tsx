import type { Metadata } from 'next';
import { ContextualGuestAccess } from '@/components/auth/ContextualGuestAccess';
import { getAcademicCatalog } from '@/lib/academics';
import { getResourceCategories, queryLibraryResourcesPaginated } from '@/lib/resources';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { isUnverifiedCollegeSentinel } from '@/lib/universities';
import { ResourceLibraryBrowser } from '@/features/resources/ResourceLibraryBrowser';
import type { ResourceLibraryFilters, ResourceSortOption, UploadDateWindow } from '@/types/resources';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Study Hub — Resource Library',
  description:
    'Sign in to access approved engineering notes, previous year questions, practical manuals, lab experiments, and reference materials.',
  robots: { index: false, follow: false },
};

interface ResourcesPageProps {
  searchParams: Promise<{
    q?: string;
    scope?: string;
    category?: string;
    categoryId?: string;
    collegeId?: string;
    branchId?: string;
    semesterId?: string;
    academicYear?: string;
    resourceType?: string;
    subject?: string;
    dateWindow?: string;
    sort?: string;
  }>;
}

export default async function ResourcesPage({ searchParams }: ResourcesPageProps) {
  const [params, ctx] = await Promise.all([searchParams, getAuthenticatedContext()]);

  if (!ctx) {
    const nextSearch = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === 'string' && value.trim()) {
        nextSearch.set(key, value.trim());
      }
    }
    const qs = nextSearch.toString();
    const nextPath = qs ? `/resources?${qs}` : '/resources';
    return <ContextualGuestAccess variant="resources" nextPath={nextPath} />;
  }

  const [categories, catalog] = await Promise.all([
    getResourceCategories(),
    getAcademicCatalog(),
  ]);

  const matchedCat = categories.find((c) => c.slug === params.category);
  const resolvedCategoryId = params.categoryId ?? (matchedCat ? String(matchedCat.id) : '');

  const isCollegeUnverified = Boolean(
    isUnverifiedCollegeSentinel(
      ctx.college.code,
      ctx.profile.collegeVerificationStatus,
    ),
  );
  const studentDisplayCollege =
    ctx.profile.collegeNameRaw?.trim() || ctx.college.shortName || ctx.college.name || '';
  const hasVerifiedOrMatchedCollege = Boolean(!isCollegeUnverified && ctx.college.id);
  const savedUniversityId = ctx.profile.universityId || ctx.college.universityId || '';
  const studentDisplayUniversity = ctx.profile.universityName?.trim() || '';
  const hasCompleteAcademicScope = Boolean(hasVerifiedOrMatchedCollege && savedUniversityId);

  // Default signed-in students to "My College Resources" automatically using saved college + university IDs
  const initialScope: 'college' | 'all' =
    params.scope === 'all' ? 'all' : 'college';

  const resolvedCollegeId =
    initialScope === 'college' && hasCompleteAcademicScope
      ? ctx.college.id
      : '';
  const resolvedUniversityId =
    initialScope === 'college' && hasCompleteAcademicScope
      ? savedUniversityId
      : '';

  const sort: ResourceSortOption =
    params.sort === 'downloads' || params.sort === 'helpful' || params.sort === 'oldest'
      ? params.sort
      : 'latest';
  const dateWindow: UploadDateWindow =
    params.dateWindow === '7d' || params.dateWindow === '30d' || params.dateWindow === '90d'
      ? params.dateWindow
      : 'all';

  const initialFilters: ResourceLibraryFilters = {
    q: params.q ?? '',
    collegeId: resolvedCollegeId,
    universityId: resolvedUniversityId,
    branchId: params.branchId ?? '',
    semesterId: params.semesterId ?? '',
    subject: params.subject ?? '',
    categoryId: resolvedCategoryId,
    academicYear: params.academicYear ?? '',
    resourceType: params.resourceType ?? '',
    dateWindow,
    sort,
  };

  const hasInitialActiveFilters = Boolean(
    initialFilters.q.trim() ||
      initialFilters.branchId ||
      initialFilters.semesterId ||
      initialFilters.subject.trim() ||
      initialFilters.categoryId ||
      initialFilters.academicYear ||
      initialFilters.resourceType ||
      initialFilters.dateWindow !== 'all' ||
      initialFilters.sort !== 'latest',
  );

  // Initially show only the 3 newest approved resources on the Study Hub landing view.
  // Deep-linked searches or filters query up to 60 matching entries across all approved resources.
  const initialLimit = hasInitialActiveFilters ? 60 : 3;

  // Never silently return unrelated college/university resources when profile scope is incomplete
  const initialResult =
    initialScope === 'college' && !hasCompleteAcademicScope
      ? { items: [], totalCount: 0, limit: initialLimit, offset: 0, hasMore: false, error: null }
      : await queryLibraryResourcesPaginated(ctx, {
          ...initialFilters,
          limit: initialLimit,
          offset: 0,
        });

  return (
    <section className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-14 lg:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-16 h-96 w-96 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
        <div className="absolute top-1/3 right-0 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-75" />
      </div>

      <div className="relative mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <div className="mb-10 border-b border-[var(--glass-stroke)] pb-8">
          <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
            Academic Resource Library
          </span>
          <h1 className="mt-4 font-serif text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl">
            Verified Engineering Materials
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {hasCompleteAcademicScope
              ? `Automatically personalized for ${studentDisplayCollege}${studentDisplayUniversity ? ` · ${studentDisplayUniversity}` : ''}. Switch anytime between My College Resources and All Resources across India.`
              : 'Complete your college and university in your academic profile to unlock My College Resources, or switch to All Resources to explore across India.'}
          </p>
        </div>

        <ResourceLibraryBrowser
          initialResources={initialResult.items}
          initialTotalCount={initialResult.totalCount}
          initialHasMore={initialResult.hasMore}
          initialError={initialResult.error}
          initialFilters={initialFilters}
          initialScope={initialScope}
          categories={categories}
          catalog={catalog}
          studentContext={{
            collegeId: hasVerifiedOrMatchedCollege ? ctx.college.id : '',
            collegeName: studentDisplayCollege,
            universityId: savedUniversityId,
            universityName: studentDisplayUniversity,
            hasCompleteAcademicScope,
            collegeVerificationStatus: ctx.profile.collegeVerificationStatus ?? 'verified',
            isCollegeUnverified,
            branchId: ctx.branch.id,
            branchName: ctx.branch.name,
            semesterNumber: ctx.semester.number,
          }}
        />
      </div>
    </section>
  );
}
