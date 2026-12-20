'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Globe2,
  Loader2,
  Lock,
  MessageSquare,
  Pin,
  Send,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { PopIn, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { IdentityBadge } from '@/components/ui/IdentityBadge';
import { cn } from '@/lib/utils';
import type { DiscussionCommentItem, DiscussionThreadDetail } from '@/types/community';

function formatDateTime(iso: string): string {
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

export function DiscussionThreadView({ initialDetail }: { initialDetail: DiscussionThreadDetail }) {
  const router = useRouter();
  const { thread, viewerState } = initialDetail;

  const [isResolved, setIsResolved] = useState(thread.isResolved);
  const [isPinned, setIsPinned] = useState(thread.isPinned);
  const [comments, setComments] = useState<DiscussionCommentItem[]>(initialDetail.comments);

  const [replyBody, setReplyBody] = useState('');
  const [posting, setPosting] = useState(false);
  const [updatingThread, setUpdatingThread] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busyCommentId, setBusyCommentId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleToggleResolved = async () => {
    setUpdatingThread(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const next = !isResolved;
      const res = await fetch(`/api/community/discussions/${thread.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isResolved: next }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not update resolution status.');
        return;
      }
      setIsResolved(next);
      setNotice(next ? 'Marked as resolved.' : 'Reopened discussion.');
    } finally {
      setUpdatingThread(false);
    }
  };

  const handleTogglePin = async () => {
    setUpdatingThread(true);
    setErrorMsg(null);
    try {
      const next = !isPinned;
      const res = await fetch(`/api/community/discussions/${thread.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPinned: next }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not toggle pin.');
        return;
      }
      setIsPinned(next);
      setNotice(next ? 'Pinned to top of branch feed.' : 'Unpinned thread.');
    } finally {
      setUpdatingThread(false);
    }
  };

  const handleDeleteThread = async () => {
    setDeleting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/community/discussions/${thread.id}`, {
        method: 'DELETE',
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not delete discussion.');
        return;
      }
      router.push('/community');
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };

  const handlePostReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyBody.trim()) return;

    setPosting(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/community/discussions/${thread.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: replyBody }),
      });
      const json = (await res.json()) as {
        comments?: DiscussionCommentItem[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not post reply.');
        return;
      }
      if (json.comments) {
        setComments(json.comments);
      }
      setReplyBody('');
      setNotice('Reply posted cleanly.');
    } finally {
      setPosting(false);
    }
  };

  const handleCommentAction = async (
    commentId: string,
    action: 'toggle_helpful' | 'toggle_accept',
  ) => {
    setBusyCommentId(commentId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/community/discussions/${thread.id}/comments`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commentId, action }),
      });
      const json = (await res.json()) as {
        comments?: DiscussionCommentItem[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not update reply.');
        return;
      }
      if (json.comments) {
        setComments(json.comments);
      }
    } finally {
      setBusyCommentId(null);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    setBusyCommentId(commentId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/community/discussions/${thread.id}/comments?commentId=${encodeURIComponent(commentId)}`,
        { method: 'DELETE' },
      );
      const json = (await res.json()) as {
        comments?: DiscussionCommentItem[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not delete reply.');
        return;
      }
      if (json.comments) {
        setComments(json.comments);
      }
      setNotice('Reply deleted.');
    } finally {
      setBusyCommentId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/community"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Student Community</span>
        </Link>

        {(viewerState.isAuthor || viewerState.isModeratorOrAdmin) && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={updatingThread}
              onClick={handleToggleResolved}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>{isResolved ? 'Reopen Thread' : 'Mark Resolved'}</span>
            </button>

            {viewerState.isModeratorOrAdmin && (
              <button
                type="button"
                disabled={updatingThread}
                onClick={handleTogglePin}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                <Pin className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                <span>{isPinned ? 'Unpin' : 'Pin'}</span>
              </button>
            )}

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-red-500/35 bg-red-500/10 px-3.5 text-xs font-medium text-red-600 dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteThread}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-red-600 px-3.5 text-xs font-semibold text-white"
              >
                {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                <span>Confirm Delete</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Discussion Card */}
      <PopIn immediate scale={0.98}>
        <article className="liquid-card p-6 sm:p-8 lg:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              {thread.postKind.replace('_', ' ')}
            </span>

            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
              {thread.isCrossBranch ? (
                <>
                  <Globe2 className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                  <span>Cross-Branch Open</span>
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                  <span>{thread.branchName ?? 'Branch Scoped'}</span>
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

            {isPinned && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--accent)]">
                <Pin className="h-3 w-3" aria-hidden="true" />
                <span>Pinned</span>
              </span>
            )}

            {isResolved && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>Resolved</span>
              </span>
            )}
          </div>

          <h1 className="mt-4 font-serif text-3xl leading-tight font-medium text-[var(--text-primary)] sm:text-4xl">
            {thread.title}
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-3 border-b border-[var(--glass-stroke)] pb-5 text-xs text-[var(--text-secondary)]">
            <UserAvatar name={thread.authorName} avatarUrl={thread.authorAvatarUrl} size="sm" />
            <div>
              <Link
                href={`/contributors/${thread.authorId}`}
                className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] hover:underline"
              >
                <span>{thread.authorName}</span>
                <IdentityBadge
                  isSuperAdmin={thread.authorIsVerifiedSuperAdmin}
                  isCollegeRep={thread.authorIsVerifiedRep}
                  size="xs"
                />
              </Link>
              <span className="ml-2 font-mono text-[11px] text-[var(--text-muted)]">
                {[thread.authorBranchShortName, formatDateTime(thread.createdAt)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          </div>

          <div className="mt-6 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-primary)] sm:text-base">
            {thread.body}
          </div>
        </article>
      </PopIn>

      {(notice || errorMsg) && (
        <PopIn
          immediate
          scale={0.97}
          className={cn(
            'rounded-2xl border p-4 text-xs font-medium',
            errorMsg
              ? 'animate-error-shake border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300'
              : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]',
          )}
        >
          {errorMsg || notice}
        </PopIn>
      )}

      {/* Replies Section */}
      <div className="liquid-card p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between border-b border-[var(--glass-stroke)] pb-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
              Peer Replies ({comments.length})
            </h2>
          </div>
        </div>

        {comments.length > 0 ? (
          <StaggerContainer immediate className="space-y-4">
            {comments.map((comment) => {
              const canDelete =
                comment.authorId === viewerState.userId || viewerState.isModeratorOrAdmin;
              const canAccept = viewerState.isAuthor || viewerState.isModeratorOrAdmin;
              const isBusy = busyCommentId === comment.id;

              return (
                <StaggerItem key={comment.id}>
                  <div
                    className={cn(
                      'rounded-2xl border p-5 transition-colors',
                      comment.isAccepted
                        ? 'border-emerald-500/40 bg-emerald-500/8'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)]',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          name={comment.authorName}
                          avatarUrl={comment.authorAvatarUrl}
                          size="sm"
                        />
                        <div>
                          <Link
                            href={`/contributors/${comment.authorId}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] hover:underline"
                          >
                            <span>{comment.authorName}</span>
                            <IdentityBadge
                              isSuperAdmin={comment.authorIsVerifiedSuperAdmin}
                              isCollegeRep={comment.authorIsVerifiedRep}
                              size="xs"
                            />
                          </Link>
                          <p className="font-mono text-[10px] text-[var(--text-muted)]">
                            {[comment.authorBranchShortName, formatDateTime(comment.createdAt)]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      </div>

                      {comment.isAccepted && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>Helpful Solution</span>
                        </span>
                      )}
                    </div>

                    <p className="mt-3.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-primary)]">
                      {comment.body}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--glass-stroke)] pt-3">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCommentAction(comment.id, 'toggle_helpful')}
                        className={cn(
                          'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-all',
                          comment.viewerHasVoted
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                        <span>Helpful ({comment.helpfulCount})</span>
                      </button>

                      {canAccept && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCommentAction(comment.id, 'toggle_accept')}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 text-[11px] font-medium text-[var(--text-secondary)] hover:border-emerald-500/40 hover:text-emerald-700 dark:hover:text-emerald-300"
                        >
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>{comment.isAccepted ? 'Unmark Solution' : 'Mark Solution'}</span>
                        </button>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteComment(comment.id)}
                          className="ml-auto inline-flex h-8 items-center gap-1 rounded-full border border-red-500/25 px-3 text-[11px] font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        ) : (
          <p className="rounded-2xl border border-dashed border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
            No replies yet. Share the first helpful explanation or resource pointer below.
          </p>
        )}

        {/* Reply Composer */}
        <form onSubmit={handlePostReply} className="mt-6 space-y-3 border-t border-[var(--glass-stroke)] pt-6">
          <label
            htmlFor="reply-body"
            className="block text-xs font-semibold text-[var(--text-primary)]"
          >
            Add Your Reply
          </label>
          <textarea
            id="reply-body"
            rows={4}
            required
            minLength={2}
            maxLength={2500}
            value={replyBody}
            onChange={(e) => setReplyBody(e.target.value)}
            placeholder="Write a clear explanation, step-by-step derivation, or study suggestion..."
            className="liquid-input p-3.5 text-sm leading-relaxed"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              Attribution comes automatically from your verified account.
            </span>
            <LiquidButton
              type="submit"
              variant="primary"
              size="md"
              loading={posting}
              className="rounded-full"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{posting ? 'Posting...' : 'Post Reply'}</span>
            </LiquidButton>
          </div>
        </form>
      </div>
    </div>
  );
}
