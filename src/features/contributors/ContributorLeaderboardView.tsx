'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Award,
  BookOpenCheck,
  Crown,
  Download,
  Loader2,
  Lock,
  Search,
  ThumbsUp,
  Upload,
  X,
} from 'lucide-react';
import { CONTRIBUTOR_BADGES } from '@/data/categories';
import { ContributorBadgePill } from '@/components/contributors/ContributorBadgePill';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';
import { PopIn, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { IdentityBadge } from '@/components/ui/IdentityBadge';
import { deduplicateBranches } from '@/lib/branch-utils';
import { cn } from '@/lib/utils';
import type { AcademicCatalog } from '@/types/auth';
import type {
  ContributorBadgeSlug,
  LeaderboardSortOption,
  PublicContributorItem,
} from '@/types/community';

interface ContributorLeaderboardViewProps {
  initialContributors: PublicContributorItem[];
  catalog: AcademicCatalog;
}

const SORT_OPTIONS: { value: LeaderboardSortOption; label: string }[] = [
  { value: 'approved', label: 'Most Approved' },
  { value: 'votes', label: 'Helpful Votes' },
  { value: 'downloads', label: 'Downloads' },
];

export function ContributorLeaderboardView({
  initialContributors,
  catalog,
}: ContributorLeaderboardViewProps) {
  const [contributors, setContributors] = useState<PublicContributorItem[]>(initialContributors);
  const [loading, setLoading] = useState(false);

  const [q, setQ] = useState('');
  const [branchId, setBranchId] = useState('');
  const [sort, setSort] = useState<LeaderboardSortOption>('approved');
  const [badgeFilter, setBadgeFilter] = useState<ContributorBadgeSlug | ''>('');

  const refreshLeaderboard = async (next: {
    q?: string;
    branchId?: string;
    sort?: LeaderboardSortOption;
  }) => {
    const activeQ = next.q ?? q;
    const activeBranch = next.branchId ?? branchId;
    const activeSort = next.sort ?? sort;

    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (activeQ.trim()) params.set('q', activeQ.trim());
      if (activeBranch) params.set('branchId', activeBranch);
      params.set('sort', activeSort);

      const res = await fetch(`/api/contributors?${params.toString()}`, { cache: 'no-store' });
      const json = (await res.json()) as { contributors?: PublicContributorItem[] };
      if (res.ok && json.contributors) {
        setContributors(json.contributors);
      }
    } finally {
      setLoading(false);
    }
  };

  const visibleContributors = useMemo(() => {
    if (!badgeFilter) return contributors;
    return contributors.filter((item) => item.badgeSlugs.includes(badgeFilter));
  }, [badgeFilter, contributors]);

  const topThree = visibleContributors.slice(0, 3);
  const remaining = visibleContributors.slice(3);

  const hasFilters = Boolean(q.trim() || branchId || badgeFilter);

  const handleReset = () => {
    setQ('');
    setBranchId('');
    setBadgeFilter('');
    setSort('approved');
    void refreshLeaderboard({ q: '', branchId: '', sort: 'approved' });
  };

  return (
    <div className="space-y-10">
      {/* Filter & Sort Controls */}
      <div className="liquid-panel p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void refreshLeaderboard({});
            }}
            className="flex flex-col gap-3 sm:flex-row lg:col-span-6"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search verified contributor name or branch..."
                aria-label="Search contributors"
                className="liquid-input h-11 pr-4 pl-10 text-xs sm:text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,var(--accent)_0%,var(--accent-secondary)_100%)] px-5 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all hover:-translate-y-0.5 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Filter</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2.5 lg:col-span-6 lg:justify-end">
            <select
              value={branchId}
              aria-label="Filter by branch"
              onChange={(e) => {
                const nextBranch = e.target.value;
                setBranchId(nextBranch);
                void refreshLeaderboard({ branchId: nextBranch });
              }}
              className="liquid-input h-10 w-full px-3 text-xs sm:w-52"
            >
              <option value="">All Branches</option>
              {deduplicateBranches(catalog.branches).map((b) => (
                <option key={b.key} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <div
              role="group"
              aria-label="Sort leaderboard"
              className="inline-flex rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-1"
            >
              {SORT_OPTIONS.map((opt) => {
                const active = sort === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setSort(opt.value);
                      void refreshLeaderboard({ sort: opt.value });
                    }}
                    className={cn(
                      'rounded-full px-3 py-1.5 font-mono text-[10px] font-semibold tracking-wider uppercase transition-all',
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* Badge Filter Bar */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--glass-stroke)] pt-4">
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-muted)]">
            Filter Badge:
          </span>
          <button
            type="button"
            onClick={() => setBadgeFilter('')}
            className={cn(
              'rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider transition-all',
              badgeFilter === ''
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--glass-stroke)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            All Contributors
          </button>
          {(
            [
              ['first-contributor', 'First Contributor'],
              ['knowledge-sharer', 'Knowledge Sharer'],
              ['community-helper', 'Community Helper'],
              ['top-contributor', 'Top Contributor'],
            ] as const
          ).map(([slug, label]) => (
            <button
              key={slug}
              type="button"
              onClick={() => setBadgeFilter(badgeFilter === slug ? '' : slug)}
              className={cn(
                'rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider transition-all',
                badgeFilter === slug
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--glass-stroke)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Leaderboard Results */}
      {visibleContributors.length > 0 ? (
        <div className="space-y-8">
          {/* Top 3 Podium Cards */}
          <StaggerContainer immediate className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {topThree.map((person, index) => (
              <StaggerItem key={person.userId}>
                <article className="liquid-card liquid-card-hover flex h-full flex-col justify-between p-6 sm:p-7">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <UserAvatar
                          name={person.fullName}
                          avatarUrl={person.avatarUrl}
                          size="lg"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/contributors/${person.userId}`}
                            className="inline-flex max-w-full items-center gap-1 truncate font-serif text-xl font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--accent)]"
                          >
                            <span className="truncate">{person.fullName}</span>
                            <IdentityBadge
                              isSuperAdmin={person.isVerifiedSuperAdmin}
                              isCollegeRep={person.isVerifiedCollegeRep}
                              size="xs"
                            />
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                            {[person.branchName, person.collegeName].filter(Boolean).join(' · ') ||
                              'Verified Student'}
                          </p>
                        </div>
                      </div>

                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold',
                          index === 0
                            ? 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                            : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
                        )}
                      >
                        {index === 0 && <Crown className="h-3 w-3" aria-hidden="true" />}
                        <span>#{index + 1}</span>
                      </span>
                    </div>

                    {person.bio && (
                      <p className="mt-4 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {person.bio}
                      </p>
                    )}

                    {person.badgeSlugs.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {person.badgeSlugs.map((slug) => (
                          <ContributorBadgePill key={slug} slug={slug} compact />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-6 space-y-4 border-t border-[var(--glass-stroke)] pt-4">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2 py-2">
                        <p className="font-serif text-lg font-medium text-[var(--text-primary)] tabular-nums">
                          {person.approvedCount}
                        </p>
                        <p className="font-mono text-[9px] tracking-wider uppercase text-[var(--text-muted)]">
                          Approved
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2 py-2">
                        <p className="font-serif text-lg font-medium text-[var(--text-primary)] tabular-nums">
                          {person.helpfulVotes}
                        </p>
                        <p className="font-mono text-[9px] tracking-wider uppercase text-[var(--text-muted)]">
                          Helpful
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2 py-2">
                        <p className="font-serif text-lg font-medium text-[var(--text-primary)] tabular-nums">
                          {person.totalDownloads}
                        </p>
                        <p className="font-mono text-[9px] tracking-wider uppercase text-[var(--text-muted)]">
                          Downloads
                        </p>
                      </div>
                    </div>

                    <LiquidLinkButton
                      href={`/contributors/${person.userId}`}
                      variant="secondary"
                      size="sm"
                      className="w-full rounded-full"
                    >
                      <span>View Contributor Profile</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </LiquidLinkButton>
                  </div>
                </article>
              </StaggerItem>
            ))}
          </StaggerContainer>

          {/* Remaining Ranked Leaderboard */}
          {remaining.length > 0 && (
            <div className="liquid-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] px-6 py-4">
                <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                  Campus Contributor Standings
                </h2>
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  Ranked by verified impact
                </span>
              </div>

              <ul className="divide-y divide-[var(--glass-stroke)]">
                {remaining.map((person, idx) => (
                  <li key={person.userId}>
                    <Link
                      href={`/contributors/${person.userId}`}
                      className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-[var(--glass-surface-subtle)]"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span className="w-8 shrink-0 font-mono text-xs font-semibold text-[var(--text-muted)]">
                          #{idx + 4}
                        </span>
                        <UserAvatar
                          name={person.fullName}
                          avatarUrl={person.avatarUrl}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="inline-flex max-w-full items-center gap-1 truncate text-sm font-semibold text-[var(--text-primary)]">
                            <span className="truncate">{person.fullName}</span>
                            <IdentityBadge
                              isSuperAdmin={person.isVerifiedSuperAdmin}
                              isCollegeRep={person.isVerifiedCollegeRep}
                              size="xs"
                            />
                          </p>
                          <p className="truncate text-xs text-[var(--text-secondary)]">
                            {[person.branchName, person.collegeName, person.semesterLabel]
                              .filter(Boolean)
                              .join(' · ') || 'Verified Student'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <div className="hidden flex-wrap gap-1.5 sm:flex">
                          {person.badgeSlugs.slice(0, 2).map((slug) => (
                            <ContributorBadgePill key={slug} slug={slug} compact />
                          ))}
                        </div>
                        <span className="inline-flex items-center gap-1 font-mono text-[var(--text-primary)]">
                          <BookOpenCheck className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                          {person.approvedCount}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[var(--text-secondary)]">
                          <ThumbsUp className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                          {person.helpfulVotes}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[var(--text-muted)]">
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          {person.totalDownloads}
                        </span>
                        <ArrowUpRight className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <PopIn className="liquid-card p-10 text-center sm:p-12">
          <Award className="mx-auto h-9 w-9 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)] sm:text-3xl">
            {hasFilters
              ? 'No contributors match the selected filters'
              : 'Be the first contributor on the BTech Corner leaderboard'}
          </h2>
          <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {hasFilters
              ? 'Try clearing your search or switching to all branches.'
              : 'BTech Corner only ranks authentic verified students with approved resource submissions. Upload high-quality notes, PYQs, or practical guides to earn your First Contributor badge.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {hasFilters && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex h-10 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-5 text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]"
              >
                Reset Filters
              </button>
            )}
            <LiquidLinkButton href="/dashboard/upload" variant="primary" size="md" className="rounded-full">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload Academic Resource</span>
            </LiquidLinkButton>
          </div>
        </PopIn>
      )}

      {/* Earned Badge Milestones Guide */}
      <div className="liquid-card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--glass-stroke)] pb-5">
          <div>
            <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent)]">
              Recognition Criteria
            </p>
            <h2 className="mt-1.5 font-serif text-2xl font-medium text-[var(--text-primary)]">
              Authentic Contribution Badges
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
            <Lock className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span>Computed strictly from approved uploads & peer votes</span>
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CONTRIBUTOR_BADGES.map((badge, idx) => (
            <div
              key={badge.id}
              className="flex flex-col justify-between rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--text-muted)]">
                    Milestone 0{idx + 1}
                  </span>
                  <Award className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                </div>
                <h3 className="mt-3 font-serif text-xl font-medium text-[var(--text-primary)]">
                  {badge.name}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {badge.description}
                </p>
              </div>
              <p className="mt-4 border-t border-[var(--glass-stroke)] pt-3 font-mono text-[10px] uppercase tracking-wider text-[var(--accent)]">
                {badge.criterion}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
