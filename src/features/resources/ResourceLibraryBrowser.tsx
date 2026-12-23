'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  Download,
  Filter,
  Globe2,
  Loader2,
  Lock,
  RotateCcw,
  Search,
  ThumbsUp,
  Upload,
  X,
} from 'lucide-react';
import { PopIn } from '@/components/ui/MotionPrimitives';
import { IdentityBadge } from '@/components/ui/IdentityBadge';
import { deduplicateBranches } from '@/lib/branch-utils';
import { RESOURCE_TYPES } from '@/lib/validations/resource';
import type { AcademicCatalog } from '@/types/auth';
import type {
  LibraryResourceItem,
  ResourceCategoryOption,
  ResourceLibraryFilters,
  ResourceSortOption,
  UploadDateWindow,
} from '@/types/resources';
import { cn } from '@/lib/utils';

interface ResourceLibraryBrowserProps {
  initialResources: LibraryResourceItem[];
  initialTotalCount: number;
  initialHasMore: boolean;
  initialError: string | null;
  initialFilters: ResourceLibraryFilters;
  initialScope?: 'college' | 'all';
  categories: ResourceCategoryOption[];
  catalog: AcademicCatalog;
  studentContext?: {
    collegeId: string;
    collegeName?: string;
    universityId?: string;
    universityName?: string;
    hasCompleteAcademicScope?: boolean;
    collegeVerificationStatus?: 'unverified' | 'matched' | 'verified';
    isCollegeUnverified?: boolean;
    branchId: string;
    branchName: string;
    semesterNumber: number;
  } | null;
}

const INITIAL_PREVIEW_LIMIT = 3;
const EXPANDED_PAGE_LIMIT = 60;

function hasActiveFilterCriteria(filters: ResourceLibraryFilters): boolean {
  return Boolean(
    filters.q.trim() ||
      filters.branchId ||
      filters.semesterId ||
      filters.categoryId ||
      filters.academicYear ||
      filters.resourceType ||
      filters.subject.trim() ||
      filters.dateWindow !== 'all' ||
      filters.sort !== 'latest',
  );
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function ResourceLibraryBrowser({
  initialResources,
  initialTotalCount,
  initialHasMore,
  initialError,
  initialFilters,
  initialScope = 'all',
  categories,
  catalog,
  studentContext,
}: ResourceLibraryBrowserProps) {
  const router = useRouter();
  const [scope, setScope] = useState<'college' | 'all'>(initialScope);
  const [resources, setResources] = useState<LibraryResourceItem[]>(initialResources);
  const [totalCount, setTotalCount] = useState<number>(initialTotalCount);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [fetchError, setFetchError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingExpand, setLoadingExpand] = useState(false);
  const [isExpanded, setIsExpanded] = useState(
    () =>
      hasActiveFilterCriteria(initialFilters) ||
      initialResources.length > INITIAL_PREVIEW_LIMIT,
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [q, setQ] = useState(initialFilters.q);
  const [collegeId, setCollegeId] = useState(initialFilters.collegeId);
  const [branchId, setBranchId] = useState(initialFilters.branchId);
  const [semesterId, setSemesterId] = useState(initialFilters.semesterId);
  const [categoryId, setCategoryId] = useState(initialFilters.categoryId);
  const [academicYear, setAcademicYear] = useState(initialFilters.academicYear);
  const [resourceType, setResourceType] = useState(initialFilters.resourceType);
  const [subject, setSubject] = useState(initialFilters.subject);
  const [dateWindow, setDateWindow] = useState<UploadDateWindow>(initialFilters.dateWindow);
  const [sort, setSort] = useState<ResourceSortOption>(initialFilters.sort);

  const abortRef = useRef<AbortController | null>(null);
  const debounceInitializedRef = useRef(false);
  const resultsHeaderRef = useRef<HTMLDivElement | null>(null);
  const prevTextQueryRef = useRef(`${initialFilters.q}\0${initialFilters.subject}`);

  const availableBranches = useMemo(
    () =>
      deduplicateBranches(catalog.branches, {
        collegeId: collegeId || undefined,
        preferredCollegeId: studentContext?.collegeId || undefined,
      }),
    [catalog.branches, collegeId, studentContext?.collegeId],
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (q.trim()) count += 1;
    if (branchId) count += 1;
    if (semesterId) count += 1;
    if (categoryId) count += 1;
    if (academicYear) count += 1;
    if (resourceType) count += 1;
    if (subject.trim()) count += 1;
    if (dateWindow !== 'all') count += 1;
    return count;
  }, [
    q,
    branchId,
    semesterId,
    categoryId,
    academicYear,
    resourceType,
    subject,
    dateWindow,
  ]);

  const activeFiltersApplied = useMemo(
    () =>
      hasActiveFilterCriteria({
        q,
        collegeId,
        branchId,
        semesterId,
        categoryId,
        academicYear,
        resourceType,
        subject,
        dateWindow,
        sort,
      }),
    [
      q,
      collegeId,
      branchId,
      semesterId,
      categoryId,
      academicYear,
      resourceType,
      subject,
      dateWindow,
      sort,
    ],
  );

  const buildSearchParams = useCallback(
    (
      filters: ResourceLibraryFilters,
      includePagination = false,
      offset = 0,
      targetScope: 'college' | 'all' = scope,
      limitOverride?: number,
    ) => {
      const params = new URLSearchParams();
      params.set('scope', targetScope);
      if (filters.q.trim()) params.set('q', filters.q.trim());
      if (filters.branchId) params.set('branchId', filters.branchId);
      if (filters.semesterId) params.set('semesterId', filters.semesterId);
      if (filters.categoryId) params.set('categoryId', filters.categoryId);
      if (filters.academicYear) params.set('academicYear', filters.academicYear);
      if (filters.resourceType) params.set('resourceType', filters.resourceType);
      if (filters.subject.trim()) params.set('subject', filters.subject.trim());
      if (filters.dateWindow !== 'all') params.set('dateWindow', filters.dateWindow);
      if (filters.sort !== 'latest') params.set('sort', filters.sort);
      if (includePagination) {
        const resolvedLimit = limitOverride ?? EXPANDED_PAGE_LIMIT;
        params.set('limit', String(resolvedLimit));
        params.set('offset', String(offset));
        if (filters.sort === 'latest') params.set('sort', 'latest');
      }
      return params;
    },
    [scope],
  );

  const syncBrowserUrl = useCallback(
    (filters: ResourceLibraryFilters, targetScope: 'college' | 'all' = scope) => {
      if (typeof window === 'undefined') return;
      const params = buildSearchParams(filters, false, 0, targetScope);
      const qs = params.toString();
      const targetUrl = qs ? `/resources?${qs}` : '/resources';
      window.history.replaceState(null, '', targetUrl);
    },
    [buildSearchParams, scope],
  );

  const fetchFiltered = useCallback(
    async (
      overrides?: Partial<ResourceLibraryFilters>,
      options: {
        append?: boolean;
        offset?: number;
        nextScope?: 'college' | 'all';
        expanded?: boolean;
        isExpanding?: boolean;
      } = {},
    ) => {
      const resolvedScope = options.nextScope ?? scope;
      const next: ResourceLibraryFilters = {
        q,
        collegeId,
        branchId,
        semesterId,
        categoryId,
        academicYear,
        resourceType,
        subject,
        dateWindow,
        sort,
        ...overrides,
      };

      const append = Boolean(options.append);
      const offset = options.offset ?? 0;
      const nextHasFilters = hasActiveFilterCriteria(next);
      const shouldExpand =
        typeof options.expanded === 'boolean'
          ? options.expanded
          : nextHasFilters;
      const requestLimit = shouldExpand || nextHasFilters ? EXPANDED_PAGE_LIMIT : INITIAL_PREVIEW_LIMIT;

      if (!append) {
        syncBrowserUrl(next, resolvedScope);
        abortRef.current?.abort();
        abortRef.current = new AbortController();
        if (options.isExpanding) {
          setLoadingExpand(true);
        } else {
          setLoading(true);
        }
      } else {
        setLoadingMore(true);
      }

      setFetchError(null);

      // Avoid showing unrelated resources if student's profile is missing college or university
      if (
        resolvedScope === 'college' &&
        studentContext &&
        (studentContext.hasCompleteAcademicScope === false || !studentContext.collegeId || !studentContext.universityId)
      ) {
        setResources([]);
        setTotalCount(0);
        setHasMore(false);
        setIsExpanded(false);
        setLoading(false);
        setLoadingMore(false);
        setLoadingExpand(false);
        return;
      }

      try {
        const apiParams = buildSearchParams(next, true, offset, resolvedScope, requestLimit);
        const res = await fetch(`/api/resources?${apiParams.toString()}`, {
          cache: 'no-store',
          signal: !append ? abortRef.current?.signal : undefined,
        });
        if (res.status === 401) {
          setResources([]);
          setTotalCount(0);
          setHasMore(false);
          setFetchError('Your session expired. Please sign in to continue.');
          if (typeof window !== 'undefined') {
            const nextTarget = `${window.location.pathname}${window.location.search}`;
            router.push(`/login?next=${encodeURIComponent(nextTarget)}`);
            router.refresh();
          }
          return;
        }
        const json = (await res.json()) as {
          resources?: LibraryResourceItem[];
          totalCount?: number;
          hasMore?: boolean;
          error?: string | null;
        };

        if (!res.ok || json.error) {
          setFetchError(json.error || 'Could not load resources right now.');
          return;
        }

        const fetched = json.resources || [];
        setResources((prev) => {
          if (!append) return fetched;
          const seen = new Set(prev.map((item) => item.id));
          const merged = [...prev];
          for (const item of fetched) {
            if (!seen.has(item.id)) merged.push(item);
          }
          return merged;
        });
        setTotalCount(typeof json.totalCount === 'number' ? json.totalCount : fetched.length);
        setHasMore(Boolean(json.hasMore));
        if (!append) {
          setIsExpanded(Boolean(options.expanded ?? nextHasFilters));
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setFetchError('Network error while filtering resources. Please retry.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setLoadingExpand(false);
      }
    },
    [
      q,
      collegeId,
      branchId,
      semesterId,
      categoryId,
      academicYear,
      resourceType,
      subject,
      dateWindow,
      sort,
      scope,
      studentContext,
      buildSearchParams,
      syncBrowserUrl,
      router,
    ],
  );

  // Debounced live search when typing in `q` or `subject` (clearing restores default 3-resource view)
  useEffect(() => {
    const signature = `${q}\0${subject}`;
    if (!debounceInitializedRef.current) {
      debounceInitializedRef.current = true;
      prevTextQueryRef.current = signature;
      return;
    }
    if (prevTextQueryRef.current === signature) {
      return;
    }
    prevTextQueryRef.current = signature;

    const timer = window.setTimeout(() => {
      void fetchFiltered();
    }, 350);

    return () => window.clearTimeout(timer);
    // Intentionally scoped to text inputs only so dropdowns apply immediately without extra lag
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, subject]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchFiltered();
  };

  const handleViewAllResources = () => {
    void fetchFiltered(undefined, { expanded: true, isExpanding: true });
  };

  const handleShowLess = () => {
    abortRef.current?.abort();
    setIsExpanded(false);
    setResources((prev) => prev.slice(0, INITIAL_PREVIEW_LIMIT));
    setHasMore(totalCount > INITIAL_PREVIEW_LIMIT);
    resultsHeaderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const clearFilters = () => {
    const defaultCollegeId =
      scope === 'college' && studentContext?.collegeId ? studentContext.collegeId : '';
    const empty: ResourceLibraryFilters = {
      q: '',
      collegeId: defaultCollegeId,
      branchId: '',
      semesterId: '',
      categoryId: '',
      academicYear: '',
      resourceType: '',
      subject: '',
      dateWindow: 'all',
      sort: 'latest',
    };
    prevTextQueryRef.current = '\0';
    setQ('');
    setCollegeId(defaultCollegeId);
    setBranchId('');
    setSemesterId('');
    setCategoryId('');
    setAcademicYear('');
    setResourceType('');
    setSubject('');
    setDateWindow('all');
    setSort('latest');
    setIsExpanded(false);
    void fetchFiltered(empty, { nextScope: scope, expanded: false });
  };

  const handleScopeSwitch = (nextScope: 'college' | 'all') => {
    if (nextScope === 'college' && !studentContext) return;
    const nextCollegeId =
      nextScope === 'college' ? studentContext?.collegeId || '' : '';
    setScope(nextScope);
    setCollegeId(nextCollegeId);
    setBranchId('');
    setIsExpanded(false);
    void fetchFiltered(
      { collegeId: nextCollegeId, branchId: '' },
      { nextScope, expanded: false },
    );
  };

  const prefersReduced = useReducedMotion();
  const controlClass = 'liquid-input h-10 w-full px-3 text-sm sm:text-xs';

  return (
    <div className="space-y-5 sm:space-y-8">
      {/* Search & Multi-Facet Filter Bar */}
      <div className="liquid-panel-strong space-y-5 p-4 sm:p-6">
        {/* Two-option Scope Switcher: My College Resources vs All Resources */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] pb-4">
          <div className="flex w-full flex-col gap-1 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-1 sm:inline-flex sm:w-auto sm:flex-row sm:flex-wrap sm:rounded-full">
            {studentContext && (
              <button
                type="button"
                onClick={() => handleScopeSwitch('college')}
                className={cn(
                  'inline-flex min-w-0 max-w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:rounded-full sm:px-4',
                  scope === 'college'
                    ? 'bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] text-[var(--accent-foreground)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  My College Resources
                  {studentContext.collegeName ? ` · ${studentContext.collegeName}` : ''}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleScopeSwitch('all')}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:rounded-full sm:px-4',
                scope === 'all'
                  ? 'bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] text-[var(--accent-foreground)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Globe2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>All Resources</span>
            </button>
          </div>
          {!studentContext && (
            <Link
              href="/login?next=/resources"
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Sign in for My College Resources
            </Link>
          )}
        </div>

        {scope === 'college' &&
          studentContext &&
          (studentContext.hasCompleteAcademicScope === false ||
            !studentContext.collegeId ||
            !studentContext.universityId) && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300"
            >
              <p>
                {studentContext.collegeId && !studentContext.universityId
                  ? 'Your profile does not include a university yet. Complete your academic profile to view My College Resources.'
                  : studentContext.collegeName
                    ? `Your college "${studentContext.collegeName}" is pending verification. Once verified, its resources will appear here automatically.`
                    : 'Your profile does not contain a college and university yet. Please complete your academic profile to unlock My College Resources.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/profile"
                  className="rounded-full border border-amber-500/40 bg-[var(--glass-surface-strong)] px-3 py-1 font-semibold text-[var(--text-primary)]"
                >
                  Open Profile
                </Link>
                <button
                  type="button"
                  onClick={() => handleScopeSwitch('all')}
                  className="rounded-full bg-[var(--accent)] px-3 py-1 font-semibold text-[var(--accent-foreground)]"
                >
                  Browse All Resources
                </button>
              </div>
            </div>
          )}

        <form onSubmit={handleSearchSubmit} className="space-y-5">
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by title, subject, branch, semester, university, type, or #tag..."
                aria-label="Search approved study resources"
                className="liquid-input h-11 w-full pr-4 pl-10 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-6 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-8px_var(--accent-glow)] active:scale-[0.965] disabled:opacity-60 sm:flex-none"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{loading ? 'Searching...' : 'Search'}</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileFiltersOpen((prev) => !prev)}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-medium text-[var(--text-primary)] md:hidden"
              >
                <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
                <ChevronDown
                  className={cn('h-3.5 w-3.5 transition-transform', mobileFiltersOpen && 'rotate-180')}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-medium text-[var(--text-primary)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)] active:scale-[0.965]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Compact horizontal category chips for 1-tap mobile filtering */}
          <div
            role="group"
            aria-label="Quick category filter"
            className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto pb-0.5 md:hidden"
          >
            <button
              type="button"
              onClick={() => {
                setCategoryId('');
                void fetchFiltered({ categoryId: '' });
              }}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
                !categoryId
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
              )}
            >
              All
            </button>
            {categories.map((cat) => {
              const active = categoryId === String(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    const nextVal = active ? '' : String(cat.id);
                    setCategoryId(nextVal);
                    void fetchFiltered({ categoryId: nextVal });
                  }}
                  className={cn(
                    'shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
                    active
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
                  )}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>

          {/* All Filter Axes + Sort */}
          <div
            className={cn(
              'grid-cols-1 gap-3 border-t border-[var(--glass-stroke)] pt-4 sm:grid-cols-2 md:grid md:grid-cols-3 lg:grid-cols-5',
              mobileFiltersOpen ? 'grid' : 'hidden md:grid',
            )}
          >
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Active Scope
              </label>
              <div className="liquid-input flex h-10 w-full items-center gap-1.5 px-3 text-xs text-[var(--text-primary)]">
                {scope === 'college' && studentContext ? (
                  <>
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <span
                      className="truncate"
                      title={[studentContext.collegeName, studentContext.universityName]
                        .filter(Boolean)
                        .join(' · ')}
                    >
                      {studentContext.collegeName || 'My College'}
                      {studentContext.universityName ? ` · ${studentContext.universityName}` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <Globe2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <span className="truncate">All Colleges &amp; Universities</span>
                  </>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Branch
              </label>
              <select
                value={branchId}
                onChange={(e) => {
                  const val = e.target.value;
                  setBranchId(val);
                  void fetchFiltered({ branchId: val });
                }}
                className={controlClass}
              >
                <option value="">
                  {studentContext ? 'My Branch & All Branches' : 'All Branches'}
                </option>
                {availableBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Semester
              </label>
              <select
                value={semesterId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSemesterId(val);
                  void fetchFiltered({ semesterId: val });
                }}
                className={controlClass}
              >
                <option value="">All Semesters</option>
                {catalog.semesters.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => {
                  const val = e.target.value;
                  setCategoryId(val);
                  void fetchFiltered({ categoryId: val });
                }}
                className={controlClass}
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={String(cat.id)}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Resource Type
              </label>
              <select
                value={resourceType}
                onChange={(e) => {
                  const val = e.target.value;
                  setResourceType(val);
                  void fetchFiltered({ resourceType: val });
                }}
                className={controlClass}
              >
                <option value="">All Formats</option>
                {RESOURCE_TYPES.map((typeName) => (
                  <option key={typeName} value={typeName}>
                    {typeName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Subject Filter
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. DBMS, Operating Systems"
                className={controlClass}
              />
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Academic Year
              </label>
              <select
                value={academicYear}
                onChange={(e) => {
                  const val = e.target.value;
                  setAcademicYear(val);
                  void fetchFiltered({ academicYear: val });
                }}
                className={controlClass}
              >
                <option value="">All Years</option>
                <option value="1">1st Year</option>
                <option value="2">2nd Year</option>
                <option value="3">3rd Year</option>
                <option value="4">4th Year</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Upload Date
              </label>
              <select
                value={dateWindow}
                onChange={(e) => {
                  const val = e.target.value as UploadDateWindow;
                  setDateWindow(val);
                  void fetchFiltered({ dateWindow: val });
                }}
                className={controlClass}
              >
                <option value="all">Any Time</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="90d">Last 90 Days</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Sort By
              </label>
              <select
                value={sort}
                onChange={(e) => {
                  const val = e.target.value as ResourceSortOption;
                  setSort(val);
                  void fetchFiltered({ sort: val });
                }}
                className={controlClass}
              >
                <option value="latest">Latest Approved</option>
                <option value="oldest">Oldest First</option>
                <option value="downloads">Most Downloaded</option>
                <option value="helpful">Most Helpful</option>
              </select>
            </div>

            {studentContext && (
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    const isScoped = branchId === studentContext.branchId;
                    const nextBranch = isScoped ? '' : studentContext.branchId;
                    const nextCollege = isScoped ? '' : studentContext.collegeId;
                    setBranchId(nextBranch);
                    setCollegeId(nextCollege);
                    void fetchFiltered({ branchId: nextBranch, collegeId: nextCollege });
                  }}
                  className={cn(
                    'h-10 w-full rounded-xl border px-3 font-mono text-[10px] uppercase transition-colors',
                    branchId === studentContext.branchId
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                      : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {branchId === studentContext.branchId
                    ? 'Scoped: My Branch (Click for All)'
                    : `Focus: ${studentContext.branchName}`}
                </button>
              </div>
            )}
          </div>
        </form>
      </div>

      {/* Visible Error State */}
      {fetchError && (
        <div
          role="alert"
          className="liquid-card flex flex-wrap items-center justify-between gap-4 border-red-500/35 bg-red-500/10 p-5 text-xs text-red-700 dark:text-red-300"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchFiltered()}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-current px-3 font-mono text-[10px] uppercase"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Results Header */}
      <div
        ref={resultsHeaderRef}
        className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] pb-4"
      >
        <p className="font-mono text-xs tracking-wider uppercase text-[var(--text-secondary)]">
          Showing {resources.length} of {totalCount} Approved{' '}
          {totalCount === 1 ? 'Resource' : 'Resources'}
        </p>
        <Link
          href={studentContext ? '/dashboard/upload' : '/register'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{studentContext ? 'Upload Study Material' : 'Join to Contribute'}</span>
        </Link>
      </div>

      {/* Results Grid, Filter Skeletons, or Authentic Empty State */}
      {loading && resources.length === 0 ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="liquid-card space-y-4 p-6">
              <div className="flex justify-between">
                <div className="liquid-skeleton h-4 w-20 rounded-full" />
                <div className="liquid-skeleton h-4 w-24 rounded-full" />
              </div>
              <div className="liquid-skeleton h-6 w-5/6 rounded-lg" />
              <div className="liquid-skeleton h-10 w-full rounded-lg" />
              <div className="liquid-skeleton h-8 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ) : resources.length === 0 ? (
        <PopIn immediate scale={0.95} className="liquid-card group p-6 text-center sm:p-12">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] transition-transform duration-200 group-hover:scale-110 sm:h-14 sm:w-14">
            <BookOpen className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-serif text-xl font-medium text-[var(--text-primary)] sm:text-3xl">
            No approved resources match these filters yet
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)] sm:mt-3">
            Reset filters or submit the first verified material for this subject.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5 sm:mt-7 sm:gap-3">
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-11 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-5 text-xs font-semibold tracking-wider uppercase text-[var(--text-primary)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)] active:scale-[0.965] sm:h-10"
            >
              Clear Filters
            </button>
            <Link
              href={studentContext ? '/dashboard/upload' : '/register'}
              className="inline-flex h-11 items-center rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.965] sm:h-10"
            >
              Submit a Resource
            </Link>
          </div>
        </PopIn>
      ) : (
        <div className="space-y-6 sm:space-y-8">
          <div
            className={cn(
              'grid grid-cols-1 gap-4 transition-opacity duration-200 md:grid-cols-2 md:gap-6 lg:grid-cols-3',
              loading && 'opacity-65',
            )}
          >
            {resources.map((item, idx) => (
              <motion.article
                key={item.id}
                initial={prefersReduced ? false : { opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.36,
                  delay: prefersReduced ? 0 : Math.min((idx % 24) * 0.03, 0.24),
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="liquid-card liquid-card-hover group flex flex-col justify-between overflow-hidden"
              >
                <div>
                  {item.hasCoverImage && (
                    <div className="h-40 w-full overflow-hidden border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/resources/${item.id}/file?mode=cover`}
                        alt={item.title}
                        className="liquid-img-zoom h-full w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="p-4 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs tracking-[0.08em] uppercase sm:text-[10px] sm:tracking-[0.14em]">
                      <span className="text-[var(--accent)]">{item.categoryName}</span>
                      <span className="text-[var(--text-muted)]">
                        {item.branchShortName} · {item.semesterLabel}
                      </span>
                    </div>

                    <Link href={`/resources/${item.id}`} className="mt-2 block sm:mt-3">
                      <h3 className="font-serif text-[17px] leading-snug font-medium text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)] sm:text-xl">
                        {item.title}
                      </h3>
                    </Link>

                    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)] sm:mt-2 sm:text-xs">
                      {item.description}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 sm:mt-3">
                      <span className="font-mono text-xs text-[var(--text-primary)] sm:text-[11px]">
                        {item.subjectName}
                        {item.unitLabel ? ` · ${item.unitLabel}` : ''}
                      </span>
                      {item.isCollegeWide && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 font-mono text-[9px] uppercase text-sky-700 dark:text-sky-300">
                          <Globe2 className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>All Branches</span>
                        </span>
                      )}
                      {!item.allowDownload && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[9px] uppercase text-amber-700 dark:text-amber-300">
                          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>Preview Only</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-4 py-3 sm:px-6 sm:py-4">
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                    {item.uploaderId && item.showIdentity ? (
                      <Link
                        href={`/contributors/${item.uploaderId}`}
                        className="inline-flex min-w-0 items-center gap-1 font-medium text-[var(--text-primary)] hover:text-[var(--accent)] hover:underline"
                      >
                        <span className="truncate">By {item.contributorName}</span>
                        <IdentityBadge
                          isSuperAdmin={item.uploaderIsVerifiedSuperAdmin}
                          isCollegeRep={item.uploaderIsVerifiedRep}
                          size="xs"
                        />
                      </Link>
                    ) : (
                      <span className="truncate font-medium text-[var(--text-secondary)]">
                        By {item.contributorName}
                      </span>
                    )}
                    <span className="shrink-0 font-mono text-xs sm:text-[10px]">{formatDate(item.createdAt)}</span>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between sm:mt-3">
                    <div className="flex items-center gap-4 font-mono text-xs text-[var(--text-secondary)] sm:text-[11px]">
                      <span className="inline-flex items-center gap-1">
                        <Download className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        {item.downloadCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        {item.helpfulCount}
                      </span>
                    </div>

                    <Link
                      href={`/resources/${item.id}`}
                      className="inline-flex min-h-8 items-center gap-1 font-mono text-xs font-semibold uppercase text-[var(--accent)] sm:text-[11px]"
                    >
                      <span>{item.allowDownload ? 'Open' : 'Preview'}</span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>

          {!activeFiltersApplied && !isExpanded && totalCount > INITIAL_PREVIEW_LIMIT && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingExpand}
                onClick={handleViewAllResources}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-white/25 bg-[linear-gradient(135deg,var(--accent)_0%,var(--accent-secondary)_100%)] px-8 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[inset_0_1px_1px_rgba(255,255,255,0.42),0_10px_24px_-8px_var(--accent-border)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.58),0_14px_28px_-8px_var(--accent-glow)] active:scale-[0.965] disabled:opacity-65 sm:w-auto"
              >
                {loadingExpand ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {loadingExpand
                    ? 'Loading All Resources...'
                    : `View All Resources (${totalCount})`}
                </span>
              </button>
            </div>
          )}

          {(activeFiltersApplied || isExpanded) && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {hasMore && (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() =>
                    void fetchFiltered(undefined, {
                      append: true,
                      offset: resources.length,
                      expanded: true,
                    })
                  }
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-7 text-xs font-semibold tracking-wider uppercase text-[var(--text-primary)] backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-[var(--accent)] disabled:opacity-60 sm:w-auto"
                >
                  {loadingMore && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{loadingMore ? 'Loading More...' : 'Load More Resources'}</span>
                </button>
              )}

              {!activeFiltersApplied && isExpanded && totalCount > INITIAL_PREVIEW_LIMIT && (
                <button
                  type="button"
                  onClick={handleShowLess}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-7 text-xs font-semibold tracking-wider uppercase text-[var(--text-primary)] backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-[var(--accent)] active:scale-[0.965] sm:w-auto"
                >
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  <span>Show Less</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
