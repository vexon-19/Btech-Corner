'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  FileQuestion,
  Globe2,
  Loader2,
  Lock,
  MessageSquare,
  MessageSquarePlus,
  Pin,
  Search,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { POST_KIND_OPTIONS } from '@/lib/validations/community';
import { LiquidButton, LiquidLinkButton } from '@/components/ui/LiquidButton';
import { PopIn, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { IdentityBadge } from '@/components/ui/IdentityBadge';
import { cn } from '@/lib/utils';
import type { PeerStudentSummary, SemesterOption } from '@/types/auth';
import type {
  DiscussionPostKind,
  DiscussionScopeFilter,
  DiscussionThreadItem,
} from '@/types/community';

interface CommunityHubViewProps {
  studentContext: {
    userId: string;
    collegeName: string;
    collegeShortName: string;
    branchId: string;
    branchName: string;
    branchShortName: string;
    semesterId: number;
    semesterLabel: string;
  };
  initialThreads: DiscussionThreadItem[];
  semesters: SemesterOption[];
  branchPeers: PeerStudentSummary[];
  peersStatus?: 'loaded' | 'unavailable';
  peersError?: string | null;
}

const KIND_META: Record<
  DiscussionPostKind,
  { label: string; badgeClass: string }
> = {
  discussion: {
    label: 'Discussion',
    badgeClass: 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
  },
  question: {
    label: 'Doubt / Q&A',
    badgeClass:
      'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:border-amber-400/35 dark:text-amber-300',
  },
  resource_request: {
    label: 'Resource Request',
    badgeClass:
      'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:border-violet-400/35 dark:text-violet-300',
  },
  study_group: {
    label: 'Study Circle',
    badgeClass:
      'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/35 dark:text-emerald-300',
  },
};

function formatRelativeDate(iso: string): string {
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

export function CommunityHubView({
  studentContext,
  initialThreads,
  semesters,
  branchPeers,
  peersStatus = 'loaded',
  peersError = null,
}: CommunityHubViewProps) {
  const router = useRouter();
  const prefersReduced = useReducedMotion();

  const [threads, setThreads] = useState<DiscussionThreadItem[]>(initialThreads);
  const [loading, setLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<DiscussionScopeFilter | 'peers'>('all');
  const [postKind, setPostKind] = useState<string>('');
  const [semesterFilter, setSemesterFilter] = useState<string>('');
  const [q, setQ] = useState('');

  const [composerOpen, setComposerOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newKind, setNewKind] = useState<DiscussionPostKind>('discussion');
  const [newSubject, setNewSubject] = useState('');
  const [newSemesterId, setNewSemesterId] = useState<string>(String(studentContext.semesterId));
  const [newCrossBranch, setNewCrossBranch] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  const fetchFeed = async (overrides?: {
    scope?: DiscussionScopeFilter;
    postKind?: string;
    semesterId?: string;
    q?: string;
  }) => {
    const scope =
      overrides?.scope ?? (activeTab === 'peers' ? 'all' : activeTab);
    const kind = overrides?.postKind ?? postKind;
    const sem = overrides?.semesterId ?? semesterFilter;
    const search = overrides?.q ?? q;

    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('scope', scope);
      if (kind) params.set('postKind', kind);
      if (sem) params.set('semesterId', sem);
      if (search.trim()) params.set('q', search.trim());

      const res = await fetch(`/api/community/discussions?${params.toString()}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as { threads?: DiscussionThreadItem[] };
      if (res.ok && json.threads) {
        setThreads(json.threads);
      }
    } finally {
      setLoading(false);
    }
  };

  const openRequestsCount = useMemo(
    () => threads.filter((t) => t.postKind === 'resource_request' && !t.isResolved).length,
    [threads],
  );

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setComposerError(null);
    try {
      const res = await fetch('/api/community/discussions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle,
          body: newBody,
          postKind: newKind,
          subjectName: newSubject,
          semesterId: newSemesterId ? Number(newSemesterId) : null,
          isCrossBranch: newCrossBranch,
        }),
      });
      const json = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !json.id) {
        setComposerError(json.error || 'Could not create discussion post.');
        return;
      }

      setComposerOpen(false);
      setNewTitle('');
      setNewBody('');
      setNewSubject('');
      setNewCrossBranch(false);
      router.push(`/community/${json.id}`);
      router.refresh();
    } catch {
      setComposerError('Network error while posting. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Server-Enforced Branch Environment Strip */}
      <div className="liquid-panel flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--accent)]">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Verified Branch Context</span>
            </span>
            <span className="font-mono text-[11px] text-[var(--text-secondary)]">
              {studentContext.collegeShortName} · {studentContext.branchName} ·{' '}
              {studentContext.semesterLabel}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Your community hub automatically scopes private branch discussions to verified{' '}
            <span className="font-medium text-[var(--text-primary)]">
              {studentContext.branchShortName}
            </span>{' '}
            classmates, plus campus-wide cross-branch threads where enabled.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <LiquidButton
            variant="primary"
            size="md"
            onClick={() => {
              setNewKind('discussion');
              setComposerOpen(true);
            }}
            className="rounded-full"
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            <span>New Discussion</span>
          </LiquidButton>
          <LiquidButton
            variant="secondary"
            size="md"
            onClick={() => {
              setNewKind('resource_request');
              setComposerOpen(true);
            }}
            className="rounded-full"
          >
            <FileQuestion className="h-4 w-4" aria-hidden="true" />
            <span>Request Notes</span>
          </LiquidButton>
        </div>
      </div>

      {/* Scope Tabs + Search & Filters */}
      <div className="liquid-panel space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] pb-4">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Community views">
            {(
              [
                ['all', 'All Discussions'],
                ['branch', `${studentContext.branchShortName} Only`],
                ['cross_branch', 'Cross-Branch Open'],
                ['peers', `Classmates (${branchPeers.length})`],
              ] as const
            ).map(([key, label]) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(key);
                    if (key !== 'peers') {
                      void fetchFeed({ scope: key });
                    }
                  }}
                  className={cn(
                    'rounded-full border px-4 py-1.5 font-mono text-[11px] font-medium uppercase tracking-wider transition-all',
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm'
                      : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
            <span>{threads.length} visible threads</span>
            <span>·</span>
            <span>{openRequestsCount} open resource requests</span>
          </div>
        </div>

        {activeTab !== 'peers' && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchFeed();
              }}
              className="flex flex-col gap-2.5 sm:flex-row lg:col-span-6"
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
                  placeholder="Search discussions, subjects, doubts..."
                  aria-label="Search community discussions"
                  className="liquid-input h-10 pr-4 pl-10 text-xs sm:text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>Search</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2 lg:col-span-6 lg:justify-end">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { value: '', label: 'All Types' },
                  ...POST_KIND_OPTIONS.map((k) => ({ value: k.value, label: k.label })),
                ].map((opt) => (
                  <button
                    key={opt.value || 'all-types'}
                    type="button"
                    onClick={() => {
                      setPostKind(opt.value);
                      void fetchFeed({ postKind: opt.value });
                    }}
                    className={cn(
                      'rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider transition-all',
                      postKind === opt.value
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--glass-stroke)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                value={semesterFilter}
                aria-label="Filter by semester"
                onChange={(e) => {
                  const val = e.target.value;
                  setSemesterFilter(val);
                  void fetchFeed({ semesterId: val });
                }}
                className="liquid-input h-9 w-full px-3 text-xs sm:w-40"
              >
                <option value="">All Semesters</option>
                {semesters.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Main View: Peers Tab OR Discussions Feed */}
      {activeTab === 'peers' ? (
        <div className="space-y-6">
          {branchPeers.length > 0 ? (
            <StaggerContainer immediate className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {branchPeers.map((peer) => (
                <StaggerItem key={peer.id}>
                  <article className="liquid-card liquid-card-hover flex h-full flex-col justify-between p-6">
                    <div>
                      <div className="flex items-start gap-3.5">
                        <UserAvatar name={peer.fullName} avatarUrl={peer.avatarUrl} size="lg" />
                        <div className="min-w-0">
                          <Link
                            href={`/contributors/${peer.id}`}
                            className="block truncate font-serif text-xl font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                          >
                            {peer.fullName}
                          </Link>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                            {[peer.collegeLabel, peer.branchLabel, peer.semesterLabel]
                              .filter(Boolean)
                              .join(' · ') || 'Verified Classmate'}
                          </p>
                        </div>
                      </div>
                      {peer.bio && (
                        <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {peer.bio}
                        </p>
                      )}
                    </div>

                    <div className="mt-5 border-t border-[var(--glass-stroke)] pt-4">
                      <Link
                        href={`/contributors/${peer.id}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
                      >
                        <span>View Contributions</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                </StaggerItem>
              ))}
            </StaggerContainer>
          ) : peersStatus === 'unavailable' ? (
            <div className="liquid-card p-10 text-center">
              <Users className="mx-auto h-8 w-8 text-amber-500" aria-hidden="true" />
              <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
                Classmate recommendations temporarily unavailable
              </h2>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
                {peersError ||
                  'We could not reach the peer directory right now. Discussions and feeds remain available — refresh in a moment to try again.'}
              </p>
            </div>
          ) : (
            <div className="liquid-card p-10 text-center">
              <Users className="mx-auto h-8 w-8 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
                No other {studentContext.branchShortName} classmates listed yet
              </h2>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
                Verified classmates from {studentContext.collegeShortName} in{' '}
                {studentContext.branchName} appear here automatically once they verify their
                account.
              </p>
            </div>
          )}
        </div>
      ) : threads.length > 0 ? (
        <StaggerContainer immediate className="space-y-4">
          {threads.map((thread) => {
            const kindCfg = KIND_META[thread.postKind] ?? KIND_META.discussion;
            return (
              <StaggerItem key={thread.id}>
                <article className="liquid-card liquid-card-hover p-6 sm:p-7">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
                            kindCfg.badgeClass,
                          )}
                        >
                          {kindCfg.label}
                        </span>

                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                          {thread.isCrossBranch ? (
                            <>
                              <Globe2 className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                              <span>Cross-Branch</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                              <span>{thread.branchShortName ?? studentContext.branchShortName}</span>
                            </>
                          )}
                        </span>

                        {thread.semesterLabel && (
                          <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                            {thread.semesterLabel}
                          </span>
                        )}

                        {thread.subjectName && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                            <BookOpen className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                            <span>{thread.subjectName}</span>
                          </span>
                        )}

                        {thread.isPinned && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--accent)]">
                            <Pin className="h-3 w-3" aria-hidden="true" />
                            <span>Pinned</span>
                          </span>
                        )}

                        {thread.isResolved && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            <span>Resolved</span>
                          </span>
                        )}
                      </div>

                      <Link
                        href={`/community/${thread.id}`}
                        className="block font-serif text-xl font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--accent)] sm:text-2xl"
                      >
                        {thread.title}
                      </Link>
                      <p className="line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {thread.body}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <LiquidLinkButton
                        href={`/community/${thread.id}`}
                        variant="secondary"
                        size="sm"
                        className="rounded-full"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{thread.replyCount} {thread.replyCount === 1 ? 'Reply' : 'Replies'}</span>
                      </LiquidLinkButton>

                      {thread.postKind === 'resource_request' && !thread.isResolved && (
                        <Link
                          href="/dashboard/upload"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                        >
                          <Upload className="h-3 w-3" aria-hidden="true" />
                          <span>Fulfill via Upload</span>
                        </Link>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--glass-stroke)] pt-4 text-xs text-[var(--text-secondary)]">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        name={thread.authorName}
                        avatarUrl={thread.authorAvatarUrl}
                        size="xs"
                      />
                      <Link
                        href={`/contributors/${thread.authorId}`}
                        className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)] hover:text-[var(--accent)] hover:underline"
                      >
                        <span>{thread.authorName}</span>
                        <IdentityBadge
                          isSuperAdmin={thread.authorIsVerifiedSuperAdmin}
                          isCollegeRep={thread.authorIsVerifiedRep}
                          size="xs"
                        />
                      </Link>
                      {thread.authorBranchShortName && (
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          · {thread.authorBranchShortName}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {formatRelativeDate(thread.createdAt)}
                    </span>
                  </div>
                </article>
              </StaggerItem>
            );
          })}
        </StaggerContainer>
      ) : (
        <PopIn className="liquid-card p-10 text-center sm:p-12">
          <Sparkles className="mx-auto h-8 w-8 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)] sm:text-3xl">
            No discussions posted yet in this view
          </h2>
          <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Start the first academic thread for {studentContext.branchName} — ask a technical doubt,
            request missing unit notes, or organize a semester revision circle.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <LiquidButton
              variant="primary"
              size="md"
              onClick={() => setComposerOpen(true)}
              className="rounded-full"
            >
              <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              <span>Start First Discussion</span>
            </LiquidButton>
          </div>
        </PopIn>
      )}

      {/* Composer Modal */}
      <AnimatePresence>
        {composerOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              aria-hidden="true"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
              onClick={() => !submitting && setComposerOpen(false)}
              className="fixed inset-0 bg-slate-950/35 backdrop-blur-sm"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="new-discussion-heading"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="liquid-panel-strong relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 sm:p-8"
            >
              <div className="flex items-start justify-between gap-4 border-b border-[var(--glass-stroke)] pb-4">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--accent)]">
                    {studentContext.collegeShortName} · {studentContext.branchName}
                  </p>
                  <h2
                    id="new-discussion-heading"
                    className="mt-1 font-serif text-2xl font-medium text-[var(--text-primary)]"
                  >
                    Publish to Student Community
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setComposerOpen(false)}
                  aria-label="Close modal"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {composerError && (
                <div className="animate-error-shake mt-4 rounded-2xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
                  {composerError}
                </div>
              )}

              <form onSubmit={handlePublish} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
                    Post Type
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {POST_KIND_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setNewKind(opt.value)}
                        className={cn(
                          'rounded-xl border px-3 py-2 text-left text-xs transition-all',
                          newKind === opt.value
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                            : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="discussion-title"
                    className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Title *
                  </label>
                  <input
                    id="discussion-title"
                    type="text"
                    required
                    minLength={6}
                    maxLength={160}
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Need Unit 3 Cryptography PYQs or viva notes"
                    className="liquid-input h-11 px-3.5 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="discussion-subject"
                      className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Subject (Optional)
                    </label>
                    <input
                      id="discussion-subject"
                      type="text"
                      maxLength={120}
                      value={newSubject}
                      onChange={(e) => setNewSubject(e.target.value)}
                      placeholder="e.g. Operating Systems, DBMS"
                      className="liquid-input h-10 px-3.5 text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="discussion-semester"
                      className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Semester Context
                    </label>
                    <select
                      id="discussion-semester"
                      value={newSemesterId}
                      onChange={(e) => setNewSemesterId(e.target.value)}
                      className="liquid-input h-10 px-3 text-xs sm:text-sm"
                    >
                      {semesters.map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="discussion-body"
                    className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Details *
                  </label>
                  <textarea
                    id="discussion-body"
                    required
                    minLength={12}
                    maxLength={4000}
                    rows={5}
                    value={newBody}
                    onChange={(e) => setNewBody(e.target.value)}
                    placeholder="Share context, exam topic, experiment doubt, or specific resource details..."
                    className="liquid-input p-3.5 text-sm leading-relaxed"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3.5">
                  <input
                    type="checkbox"
                    checked={newCrossBranch}
                    onChange={(e) => setNewCrossBranch(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-[var(--accent)]"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Allow Cross-Branch Participation ({studentContext.collegeShortName})
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      Leave unchecked to keep this discussion visible exclusively to{' '}
                      {studentContext.branchName} peers.
                    </p>
                  </div>
                </label>

                <div className="flex items-center justify-end gap-3 border-t border-[var(--glass-stroke)] pt-4">
                  <LiquidButton
                    variant="secondary"
                    size="md"
                    disabled={submitting}
                    onClick={() => setComposerOpen(false)}
                    className="rounded-full"
                  >
                    Cancel
                  </LiquidButton>
                  <LiquidButton
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={submitting}
                    className="rounded-full"
                  >
                    <span>{submitting ? 'Publishing...' : 'Publish Post'}</span>
                  </LiquidButton>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
