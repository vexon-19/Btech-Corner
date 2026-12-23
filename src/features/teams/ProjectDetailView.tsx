'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Bookmark,
  Code2,
  ExternalLink,
  Eye,
  Film,
  Flag,
  Heart,
  Loader2,
  MessageSquare,
  Pencil,
  Reply,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { PostProjectForm } from '@/features/teams/PostProjectForm';
import { buildTeamsMediaUrl } from '@/lib/teams-media-url';
import { cn } from '@/lib/utils';
import type { AuthenticatedContext } from '@/types/auth';
import type {
  ProjectCardItem,
  ProjectCommentItem,
  TeamSummaryItem,
} from '@/types/teams';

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

export function ProjectDetailView({
  initialProject,
  initialComments,
  authContext,
  myTeams,
}: {
  initialProject: ProjectCardItem;
  initialComments: ProjectCommentItem[];
  authContext: AuthenticatedContext | null;
  myTeams: TeamSummaryItem[];
}) {
  const router = useRouter();
  const [project, setProject] = useState<ProjectCardItem>(initialProject);
  const [comments, setComments] = useState<ProjectCommentItem[]>(initialComments);
  const [viewsCount, setViewsCount] = useState(initialProject.viewsCount);
  const [liked, setLiked] = useState(initialProject.viewerHasLiked);
  const [likesCount, setLikesCount] = useState(initialProject.likesCount);
  const [bookmarked, setBookmarked] = useState(initialProject.viewerHasBookmarked);
  const [bookmarksCount, setBookmarksCount] = useState(initialProject.bookmarksCount);

  const [activeLightbox, setActiveLightbox] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [commentBody, setCommentBody] = useState('');
  const [replyingTo, setReplyingTo] = useState<ProjectCommentItem | null>(null);
  const [commentBusy, setCommentBusy] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate or misleading project content');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const viewTrackedRef = useRef(false);

  useEffect(() => {
    if (viewTrackedRef.current) return;
    viewTrackedRef.current = true;
    fetch(`/api/teams/projects/${project.id}/view`, { method: 'POST' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { viewsCount?: number } | null) => {
        if (data && typeof data.viewsCount === 'number') {
          setViewsCount(data.viewsCount);
        }
      })
      .catch(() => {
        // Non-blocking telemetry
      });
  }, [project.id]);

  const thumbUrl = buildTeamsMediaUrl(project.thumbnailPath);
  const videoStreamUrl = buildTeamsMediaUrl(project.demoVideoPath);
  const screenshotUrls = project.screenshotPaths
    .map((p) => buildTeamsMediaUrl(p))
    .filter((u): u is string => Boolean(u));

  const handleToggleLike = async () => {
    if (!authContext) {
      setToast({ type: 'err', text: 'Sign in to like this project.' });
      return;
    }
    const res = await fetch(`/api/teams/projects/${project.id}/like`, { method: 'POST' });
    const json = (await res.json()) as { liked?: boolean; likesCount?: number; error?: string };
    if (!res.ok) {
      setToast({ type: 'err', text: json.error || 'Could not update like.' });
      return;
    }
    setLiked(Boolean(json.liked));
    setLikesCount(json.likesCount ?? likesCount);
  };

  const handleToggleBookmark = async () => {
    if (!authContext) {
      setToast({ type: 'err', text: 'Sign in to bookmark projects.' });
      return;
    }
    const res = await fetch(`/api/teams/projects/${project.id}/bookmark`, { method: 'POST' });
    const json = (await res.json()) as {
      bookmarked?: boolean;
      bookmarksCount?: number;
      error?: string;
    };
    if (!res.ok) {
      setToast({ type: 'err', text: json.error || 'Could not update bookmark.' });
      return;
    }
    setBookmarked(Boolean(json.bookmarked));
    setBookmarksCount(json.bookmarksCount ?? bookmarksCount);
    setToast({
      type: 'ok',
      text: json.bookmarked ? 'Project bookmarked!' : 'Removed from bookmarks.',
    });
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/teams/projects/${project.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setToast({ type: 'ok', text: 'Project link copied to clipboard.' });
    } catch {
      setToast({ type: 'err', text: 'Unable to copy link automatically.' });
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authContext) {
      setToast({ type: 'err', text: 'Sign in to comment.' });
      return;
    }
    if (!commentBody.trim()) return;
    setCommentBusy(true);
    try {
      const res = await fetch(`/api/teams/projects/${project.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          body: commentBody.trim(),
          parentCommentId: replyingTo?.id ?? null,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'Could not post comment.' });
        return;
      }
      const detailRes = await fetch(`/api/teams/projects/${project.id}`, { cache: 'no-store' });
      if (detailRes.ok) {
        const fresh = (await detailRes.json()) as {
          project: ProjectCardItem;
          comments: ProjectCommentItem[];
        };
        setProject(fresh.project);
        setComments(fresh.comments);
      }
      setCommentBody('');
      setReplyingTo(null);
      setToast({ type: 'ok', text: 'Comment posted!' });
    } catch {
      setToast({ type: 'err', text: 'Network error posting comment.' });
    } finally {
      setCommentBusy(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    const res = await fetch(
      `/api/teams/projects/${project.id}/comments?commentId=${encodeURIComponent(commentId)}`,
      { method: 'DELETE' },
    );
    if (res.ok) {
      const detailRes = await fetch(`/api/teams/projects/${project.id}`, { cache: 'no-store' });
      if (detailRes.ok) {
        const fresh = (await detailRes.json()) as {
          project: ProjectCardItem;
          comments: ProjectCommentItem[];
        };
        setProject(fresh.project);
        setComments(fresh.comments);
      }
    }
  };

  const handleDeleteProject = async () => {
    setDeleteBusy(true);
    try {
      const res = await fetch(`/api/teams/projects/${project.id}`, { method: 'DELETE' });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'Could not delete project.' });
        return;
      }
      router.push('/teams');
      router.refresh();
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportBusy(true);
    try {
      const res = await fetch(`/api/teams/projects/${project.id}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reportReason, details: reportDetails }),
      });
      const json = (await res.json()) as { success?: boolean; message?: string; error?: string };
      if (!res.ok || !json.success) {
        setToast({ type: 'err', text: json.error || 'Could not submit report.' });
        return;
      }
      setToast({ type: 'ok', text: json.message || 'Report submitted.' });
      setReportOpen(false);
      setReportDetails('');
    } finally {
      setReportBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-5 py-8 sm:px-8 lg:py-10">
      <div>
        <Link
          href="/teams"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Teams &amp; Projects Hub</span>
        </Link>
      </div>

      {toast && (
        <div
          role="status"
          className={cn(
            'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium',
            toast.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300',
          )}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {editing ? (
        <PostProjectForm
          myTeams={myTeams}
          initialProject={project}
          onCancel={() => setEditing(false)}
          onSuccess={async () => {
            setEditing(false);
            const res = await fetch(`/api/teams/projects/${project.id}`, { cache: 'no-store' });
            if (res.ok) {
              const fresh = (await res.json()) as {
                project: ProjectCardItem;
                comments: ProjectCommentItem[];
              };
              setProject(fresh.project);
              setComments(fresh.comments);
            }
            setToast({ type: 'ok', text: 'Project updated cleanly!' });
            router.refresh();
          }}
        />
      ) : (
        <>
          <div className="liquid-panel overflow-hidden">
            {thumbUrl && (
              <div className="relative aspect-[21/9] w-full overflow-hidden border-b border-[var(--glass-stroke)] bg-slate-950/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={thumbUrl}
                  alt={project.title}
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                    {project.category}
                  </span>
                  <span className="rounded-full border border-[var(--glass-stroke)] px-3 py-1 font-mono text-[11px] uppercase text-[var(--text-secondary)]">
                    {project.projectStatus.replace('_', ' ')}
                  </span>
                  {project.isFeatured && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      Featured Project
                    </span>
                  )}
                </div>

                {project.viewerCanEdit && (
                  <div className="flex items-center gap-2">
                    <LiquidButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setEditing(true)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit Post</span>
                    </LiquidButton>
                    <LiquidButton
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => setConfirmDeleteOpen(true)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </LiquidButton>
                  </div>
                )}
              </div>

              <div>
                <h1 className="font-serif text-3xl font-medium text-[var(--text-primary)] sm:text-4xl">
                  {project.title}
                </h1>
                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
                  <div className="flex items-center gap-2">
                    <UserAvatar
                      name={project.ownerName}
                      avatarUrl={project.ownerAvatarUrl}
                      size="xs"
                    />
                    <span>
                      Published by <strong className="text-[var(--text-primary)]">{project.ownerName}</strong>
                    </span>
                  </div>
                  {project.teamId && project.teamName && (
                    <Link
                      href={`/teams/${project.teamId}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-medium text-[var(--accent)]"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>
                        {project.teamName} ({project.teamUsername})
                      </span>
                    </Link>
                  )}
                  <span className="text-[var(--text-muted)]">Posted {formatDate(project.createdAt)}</span>
                </div>
              </div>

              {/* Action Buttons & Live Social Counters */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleToggleLike}
                    className={cn(
                      'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-all',
                      liked
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-primary)] hover:border-rose-500/40',
                    )}
                  >
                    <Heart className={cn('h-4 w-4', liked && 'fill-current')} />
                    <span>{liked ? 'Liked' : 'Like'}</span>
                    <span className="font-mono">({likesCount})</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleBookmark}
                    className={cn(
                      'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-all',
                      bookmarked
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-primary)]',
                    )}
                  >
                    <Bookmark className={cn('h-4 w-4', bookmarked && 'fill-current')} />
                    <span>{bookmarked ? 'Saved' : 'Bookmark'}</span>
                    <span className="font-mono">({bookmarksCount})</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
                  >
                    <Share2 className="h-4 w-4" />
                    <span>Share</span>
                  </button>

                  <span className="inline-flex items-center gap-1.5 px-2 text-xs text-[var(--text-secondary)]">
                    <Eye className="h-4 w-4" />
                    <span className="font-mono">{viewsCount} unique views</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {project.githubUrl && (
                    <a
                      href={project.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
                    >
                      <Code2 className="h-4 w-4" />
                      <span>GitHub Repository</span>
                    </a>
                  )}
                  {project.liveUrl && (
                    <a
                      href={project.liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-4 text-xs font-semibold text-white"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>Live Project</span>
                    </a>
                  )}
                  {authContext && (
                    <button
                      type="button"
                      onClick={() => setReportOpen(true)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] px-3 text-xs text-[var(--text-muted)] hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>Report</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                  Project Overview &amp; Architecture
                </h2>
                <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                  {project.description}
                </p>
              </div>

              {/* Technologies */}
              <div className="space-y-2">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Technologies Used
                </p>
                <div className="flex flex-wrap gap-2">
                  {project.technologies.map((tech) => (
                    <span
                      key={tech}
                      className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-medium text-[var(--accent)]"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>

              {/* Contributors */}
              {project.teamMembersDisplay.length > 0 && (
                <div className="space-y-2">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    Team Builders &amp; Credits
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {project.teamMembersDisplay.map((member, idx) => (
                      <span
                        key={`${member.name}-${idx}`}
                        className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-1 text-xs text-[var(--text-primary)]"
                      >
                        <strong>{member.name}</strong> ·{' '}
                        <span className="text-[var(--text-secondary)]">{member.role}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Screenshots Gallery */}
              {screenshotUrls.length > 0 && (
                <div className="space-y-3">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    Project Screenshots
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {screenshotUrls.map((url, idx) => (
                      <button
                        key={url}
                        type="button"
                        onClick={() => setActiveLightbox(url)}
                        className="overflow-hidden rounded-2xl border border-[var(--glass-stroke)] transition-transform hover:scale-[1.01]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={`${project.title} screenshot ${idx + 1}`}
                          className="aspect-[16/10] w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Optional Demo Video */}
              {(videoStreamUrl || project.demoVideoUrl) && (
                <div className="space-y-3">
                  <p className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    <Film className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Demo Video</span>
                  </p>
                  {videoStreamUrl && (
                    <video
                      controls
                      preload="metadata"
                      className="w-full max-w-3xl rounded-2xl border border-[var(--glass-stroke)] bg-black"
                      src={videoStreamUrl}
                    />
                  )}
                  {project.demoVideoUrl && (
                    <a
                      href={project.demoVideoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open External Demo Video</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Comments & Replies Section */}
          <section id="comments" className="liquid-panel p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-[var(--glass-stroke)] pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-[var(--accent)]" />
                <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                  Feedback &amp; Comments ({project.commentsCount})
                </h2>
              </div>
            </div>

            {authContext ? (
              <form onSubmit={handlePostComment} className="space-y-3">
                {replyingTo && (
                  <div className="flex items-center justify-between rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-xs">
                    <span>
                      Replying to <strong>{replyingTo.authorName}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      className="font-semibold text-[var(--accent)]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <textarea
                    rows={2}
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Share technical feedback, ask about stack choices, or congratulate the team..."
                    className="liquid-input flex-1 p-3 text-sm"
                  />
                  <LiquidButton
                    type="submit"
                    variant="primary"
                    disabled={commentBusy || !commentBody.trim()}
                    className="self-end"
                  >
                    {commentBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>Post</span>
                  </LiquidButton>
                </div>
              </form>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                <Link href={`/login?next=/teams/projects/${project.id}`} className="font-semibold text-[var(--accent)] hover:underline">
                  Sign in
                </Link>{' '}
                to post feedback or reply to builders.
              </p>
            )}

            <div className="space-y-4">
              {comments.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No comments yet. Start the discussion!
                </p>
              ) : (
                comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          name={comment.authorName}
                          avatarUrl={comment.authorAvatarUrl}
                          size="sm"
                        />
                        <div>
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {comment.authorName}
                            {comment.authorBranchShortName && (
                              <span className="ml-2 font-mono text-[10px] text-[var(--accent)]">
                                {comment.authorBranchShortName}
                              </span>
                            )}
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)]">
                            {formatDate(comment.createdAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {authContext && (
                          <button
                            type="button"
                            onClick={() => setReplyingTo(comment)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)]"
                          >
                            <Reply className="h-3 w-3" />
                            <span>Reply</span>
                          </button>
                        )}
                        {authContext && comment.authorId === authContext.userId && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(comment.id)}
                            className="text-[11px] text-red-600 hover:underline dark:text-red-400"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="whitespace-pre-line text-xs leading-relaxed text-[var(--text-secondary)]">
                      {comment.body}
                    </p>

                    {comment.replies.length > 0 && (
                      <div className="space-y-2 border-l-2 border-[var(--accent-border)] pl-4">
                        {comment.replies.map((rep) => (
                          <div
                            key={rep.id}
                            className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[var(--text-primary)]">
                                {rep.authorName}
                              </span>
                              {authContext && rep.authorId === authContext.userId && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(rep.id)}
                                  className="text-[10px] text-red-600 hover:underline"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                            <p className="text-xs text-[var(--text-secondary)]">{rep.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </>
      )}

      {/* Lightbox */}
      {activeLightbox && (
        <div
          onClick={() => setActiveLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={activeLightbox}
            alt="Full screenshot preview"
            className="max-h-[90vh] max-w-full rounded-2xl border border-white/20 object-contain"
          />
        </div>
      )}

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitReport}
            className="liquid-panel-strong w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                Report Project
              </h3>
              <button type="button" onClick={() => setReportOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                Reason
              </label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="liquid-input h-10 px-3 text-xs"
              >
                <option value="Plagiarism or stolen codebase">Plagiarism or stolen codebase</option>
                <option value="Spam or misleading links">Spam or misleading links</option>
                <option value="Inappropriate or abusive content">Inappropriate or abusive content</option>
                <option value="Other policy violation">Other policy violation</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                Additional Details
              </label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Describe why moderators should review this project..."
                className="liquid-input p-3 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <LiquidButton type="button" variant="secondary" size="sm" onClick={() => setReportOpen(false)}>
                Cancel
              </LiquidButton>
              <LiquidButton type="submit" variant="destructive" size="sm" disabled={reportBusy}>
                {reportBusy ? 'Submitting...' : 'Submit Report'}
              </LiquidButton>
            </div>
          </form>
        </div>
      )}

      <AdminConfirmModal
        open={confirmDeleteOpen}
        title="Delete Project Showcase?"
        description={`Are you sure you want to permanently remove "${project.title}"?`}
        confirmLabel="Delete Permanently"
        destructive
        busy={deleteBusy}
        onCancel={() => !deleteBusy && setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteProject}
      />
    </div>
  );
}
