'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ExternalLink,
  Eye,
  EyeOff,
  MessageSquare,
  Pin,
  PinOff,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { deduplicateBranches } from '@/lib/branch-utils';
import { cn } from '@/lib/utils';
import type {
  AdminCommentListItem,
  AdminDiscussionListItem,
} from '@/types/admin';
import type { BranchOption } from '@/types/auth';

type CommunityTab = 'discussions' | 'comments';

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

export function AdminCommunityView({
  initialDiscussions,
  initialComments,
  branches,
}: {
  initialDiscussions: AdminDiscussionListItem[];
  initialComments: AdminCommentListItem[];
  branches: BranchOption[];
}) {
  const [discussions, setDiscussions] =
    useState<AdminDiscussionListItem[]>(initialDiscussions);
  const [comments, setComments] =
    useState<AdminCommentListItem[]>(initialComments);

  const [activeTab, setActiveTab] = useState<CommunityTab>('discussions');
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [postKindFilter, setPostKindFilter] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<
    'all' | 'pinned' | 'hidden'
  >('all');

  const [pendingAction, setPendingAction] = useState<{
    targetType: 'discussion' | 'comment';
    targetId: string;
    title: string;
    action: 'pin' | 'unpin' | 'hide' | 'restore' | 'delete';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const uniqueBranches = useMemo(() => deduplicateBranches(branches), [branches]);
  const branchFilterMap = useMemo(
    () => new Map(uniqueBranches.map((b) => [b.key, new Set(b.branchIds)])),
    [uniqueBranches]
  );

  const filteredDiscussions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const allowedBranchIds = branchFilter ? branchFilterMap.get(branchFilter) : null;
    return discussions.filter((d) => {
      if (allowedBranchIds && (!d.branchId || !allowedBranchIds.has(d.branchId))) return false;
      if (postKindFilter && d.postKind !== postKindFilter) return false;
      if (visibilityFilter === 'pinned' && !d.isPinned) return false;
      if (visibilityFilter === 'hidden' && !d.isHidden) return false;
      if (q) {
        const matches =
          d.title.toLowerCase().includes(q) ||
          d.body.toLowerCase().includes(q) ||
          d.authorName.toLowerCase().includes(q) ||
          (d.subjectName?.toLowerCase().includes(q) ?? false);
        if (!matches) return false;
      }
      return true;
    });
  }, [branchFilter, branchFilterMap, discussions, postKindFilter, searchQuery, visibilityFilter]);

  const filteredComments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return comments.filter((c) => {
      if (!q) return true;
      return (
        c.body.toLowerCase().includes(q) ||
        c.authorName.toLowerCase().includes(q) ||
        c.discussionTitle.toLowerCase().includes(q)
      );
    });
  }, [comments, searchQuery]);

  const openActionModal = (
    targetType: 'discussion' | 'comment',
    targetId: string,
    title: string,
    action: 'pin' | 'unpin' | 'hide' | 'restore' | 'delete'
  ) => {
    setPendingAction({ targetType, targetId, title, action });
    setReason(
      action === 'pin'
        ? 'Pinned helpful discussion for student cohort.'
        : action === 'unpin'
          ? 'Unpinned from top slot.'
          : action === 'restore'
            ? 'Reviewed and restored post visibility.'
            : ''
    );
  };

  const handleConfirm = async () => {
    if (!pendingAction) return;
    if (reason.trim().length < 3) {
      setToast({
        type: 'err',
        text: 'Provide a moderation reason (at least 3 characters).',
      });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/admin/community', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: pendingAction.targetType,
          targetId: pendingAction.targetId,
          action: pendingAction.action,
          reason: reason.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setToast({
          type: 'err',
          text: data.error || 'Community moderation action failed.',
        });
        return;
      }

      if (pendingAction.targetType === 'discussion') {
        if (pendingAction.action === 'delete') {
          setDiscussions((prev) =>
            prev.filter((d) => d.id !== pendingAction.targetId)
          );
          setComments((prev) =>
            prev.filter((c) => c.discussionId !== pendingAction.targetId)
          );
        } else {
          setDiscussions((prev) =>
            prev.map((d) => {
              if (d.id !== pendingAction.targetId) return d;
              if (pendingAction.action === 'pin') return { ...d, isPinned: true };
              if (pendingAction.action === 'unpin') return { ...d, isPinned: false };
              if (pendingAction.action === 'hide') {
                return { ...d, isHidden: true, moderationReason: reason.trim() };
              }
              if (pendingAction.action === 'restore') {
                return { ...d, isHidden: false, moderationReason: null };
              }
              return d;
            })
          );
        }
      } else if (pendingAction.action === 'delete') {
        setComments((prev) =>
          prev.filter((c) => c.id !== pendingAction.targetId)
        );
      }

      setToast({
        type: 'ok',
        text: data.message || 'Community moderation applied.',
      });
      setPendingAction(null);
    } catch {
      setToast({
        type: 'err',
        text: 'Network error applying moderation action.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
            Community Safeguards
          </p>
          <h2 className="font-serif text-2xl font-normal text-[var(--text-primary)]">
            Community Discussions & Replies
          </h2>
        </div>

        {toast && (
          <div
            role="status"
            className={cn(
              'flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium',
              toast.type === 'err'
                ? 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300'
                : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
            )}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('discussions')}
          className={cn(
            'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-all',
            activeTab === 'discussions'
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-[var(--glass-glow)]'
              : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]'
          )}
        >
          <span>Discussions</span>
          <span className="rounded-full bg-[var(--glass-surface-strong)] px-2 py-0.5 font-mono text-[10px]">
            {discussions.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('comments')}
          className={cn(
            'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-all',
            activeTab === 'comments'
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-[var(--glass-glow)]'
              : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]'
          )}
        >
          <span>Replies</span>
          <span className="rounded-full bg-[var(--glass-surface-strong)] px-2 py-0.5 font-mono text-[10px]">
            {comments.length}
          </span>
        </button>
      </div>

      {/* Filters */}
      <section className="liquid-panel p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className={cn('relative', activeTab === 'comments' ? 'lg:col-span-4' : 'lg:col-span-1')}>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'discussions'
                  ? 'Search post title, content, author...'
                  : 'Search reply content, author, discussion...'
              }
              className="liquid-input py-2 pl-9 pr-3 text-xs"
            />
          </div>

          {activeTab === 'discussions' && (
            <>
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                aria-label="Filter by branch"
                className="liquid-input py-2 px-3 text-xs"
              >
                <option value="">All Branches</option>
                {uniqueBranches.map((branch) => (
                  <option key={branch.key} value={branch.key}>
                    {branch.name}
                  </option>
                ))}
              </select>

              <select
                value={postKindFilter}
                onChange={(e) => setPostKindFilter(e.target.value)}
                aria-label="Filter by post type"
                className="liquid-input py-2 px-3 text-xs"
              >
                <option value="">All Post Types</option>
                <option value="question">Question</option>
                <option value="discussion">Discussion</option>
                <option value="study_group">Study Group</option>
                <option value="announcement">Announcement</option>
              </select>

              <select
                value={visibilityFilter}
                onChange={(e) =>
                  setVisibilityFilter(
                    e.target.value as 'all' | 'pinned' | 'hidden'
                  )
                }
                aria-label="Filter by moderation state"
                className="liquid-input py-2 px-3 text-xs"
              >
                <option value="all">All Visibility</option>
                <option value="pinned">Pinned Only</option>
                <option value="hidden">Hidden Only</option>
              </select>
            </>
          )}
        </div>
      </section>

      {/* Discussions or Replies list */}
      {activeTab === 'discussions' ? (
        <div className="space-y-3">
          {filteredDiscussions.length === 0 ? (
            <div className="liquid-panel p-10 text-center text-xs text-[var(--text-secondary)]">
              No community discussions match the current filters.
            </div>
          ) : (
            filteredDiscussions.map((item) => (
              <div
                key={item.id}
                className="liquid-panel flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                      {item.postKind.replace('_', ' ')}
                    </span>
                    <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      {item.isCrossBranch ? 'Cross-Branch' : item.branchName}
                    </span>
                    {item.isPinned && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                        <Pin className="h-3 w-3" aria-hidden="true" />
                        Pinned
                      </span>
                    )}
                    {item.isHidden && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-red-500/35 bg-red-500/12 px-2.5 py-0.5 text-[10px] font-semibold text-red-700 dark:text-red-300">
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                        Hidden
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </h3>
                  <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                    {item.body}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-muted)]">
                    <span>
                      Author:{' '}
                      <strong className="font-medium text-[var(--text-secondary)]">
                        {item.authorName}
                      </strong>
                    </span>
                    {item.subjectName && <span>Subject: {item.subjectName}</span>}
                    {item.semesterLabel && <span>{item.semesterLabel}</span>}
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="h-3 w-3" aria-hidden="true" />
                      {item.replyCount} replies
                    </span>
                    <span>Posted {formatDate(item.createdAt)}</span>
                  </div>

                  {item.moderationReason && (
                    <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
                      Moderation reason: {item.moderationReason}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                  <Link
                    href={`/community/${encodeURIComponent(item.id)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open Thread</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() =>
                      openActionModal(
                        'discussion',
                        item.id,
                        item.title,
                        item.isPinned ? 'unpin' : 'pin'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                  >
                    {item.isPinned ? (
                      <>
                        <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Unpin</span>
                      </>
                    ) : (
                      <>
                        <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Pin</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openActionModal(
                        'discussion',
                        item.id,
                        item.title,
                        item.isHidden ? 'restore' : 'hide'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                  >
                    {item.isHidden ? (
                      <>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Restore</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hide</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openActionModal(
                        'discussion',
                        item.id,
                        item.title,
                        'delete'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-red-500/35 bg-red-500/12 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-500/20 dark:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredComments.length === 0 ? (
            <div className="liquid-panel p-10 text-center text-xs text-[var(--text-secondary)]">
              No community replies match your search.
            </div>
          ) : (
            filteredComments.map((comment) => (
              <div
                key={comment.id}
                className="liquid-panel flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {comment.authorName}
                    </span>
                    <span>replied in</span>
                    <Link
                      href={`/community/${encodeURIComponent(comment.discussionId)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[var(--accent)] hover:underline"
                    >
                      {comment.discussionTitle}
                    </Link>
                    <span>on {formatDate(comment.createdAt)}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {comment.body}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    openActionModal(
                      'comment',
                      comment.id,
                      `reply by ${comment.authorName}`,
                      'delete'
                    )
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-red-500/35 bg-red-500/12 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-500/20 dark:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete Reply</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}

      <AdminConfirmModal
        open={Boolean(pendingAction)}
        title={
          pendingAction
            ? `${pendingAction.action.toUpperCase()}: "${pendingAction.title}"`
            : 'Moderate Item'
        }
        description={
          pendingAction?.action === 'delete'
            ? 'Deleting removes this community post permanently and logs your reason in the immutable audit trail.'
            : 'This visibility or pin change applies immediately and is recorded in the admin audit log.'
        }
        confirmLabel="Apply Moderation"
        destructive={
          pendingAction?.action === 'delete' || pendingAction?.action === 'hide'
        }
        busy={busy}
        reasonRequired
        reasonValue={reason}
        onReasonChange={setReason}
        onCancel={() => !busy && setPendingAction(null)}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
