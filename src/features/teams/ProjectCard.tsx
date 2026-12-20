'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  Code2,
  ExternalLink,
  Eye,
  Heart,
  Layers,
  MessageSquare,
  Pencil,
  Share2,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { buildTeamsMediaUrl } from '@/lib/teams-media-url';
import { cn } from '@/lib/utils';
import type { ProjectCardItem, ProjectStatus } from '@/types/teams';

const STATUS_BADGE_MAP: Record<ProjectStatus, { label: string; className: string }> = {
  planning: {
    label: 'Planning',
    className: 'border-slate-400/35 bg-slate-500/12 text-[var(--text-secondary)]',
  },
  in_progress: {
    label: 'In Progress',
    className: 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300',
  },
  mvp: {
    label: 'MVP Built',
    className: 'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
  },
  completed: {
    label: 'Completed',
    className: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
  live: {
    label: 'Live',
    className: 'border-emerald-500/40 bg-emerald-500/16 text-emerald-700 dark:text-emerald-300',
  },
};

export function ProjectCard({
  project,
  isAuthenticated,
  onLikeChange,
  onBookmarkChange,
  onEdit,
  onDelete,
  onToast,
}: {
  project: ProjectCardItem;
  isAuthenticated: boolean;
  onLikeChange?: (projectId: string, liked: boolean, likesCount: number) => void;
  onBookmarkChange?: (projectId: string, bookmarked: boolean, bookmarksCount: number) => void;
  onEdit?: (project: ProjectCardItem) => void;
  onDelete?: (project: ProjectCardItem) => void;
  onToast?: (msg: { type: 'ok' | 'err'; text: string }) => void;
}) {
  const [liked, setLiked] = useState(project.viewerHasLiked);
  const [likesCount, setLikesCount] = useState(project.likesCount);
  const [bookmarked, setBookmarked] = useState(project.viewerHasBookmarked);
  const [bookmarksCount, setBookmarksCount] = useState(project.bookmarksCount);
  const [likeBusy, setLikeBusy] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);

  const thumbUrl = buildTeamsMediaUrl(project.thumbnailPath);
  const statusBadge = STATUS_BADGE_MAP[project.projectStatus];

  const handleToggleLike = async () => {
    if (!isAuthenticated) {
      onToast?.({ type: 'err', text: 'Sign in to like and support student projects.' });
      return;
    }
    if (likeBusy) return;
    setLikeBusy(true);
    try {
      const res = await fetch(`/api/teams/projects/${project.id}/like`, { method: 'POST' });
      const json = (await res.json()) as { liked?: boolean; likesCount?: number; error?: string };
      if (!res.ok) {
        onToast?.({ type: 'err', text: json.error || 'Could not update like.' });
        return;
      }
      const nextLiked = Boolean(json.liked);
      const nextCount = json.likesCount ?? likesCount;
      setLiked(nextLiked);
      setLikesCount(nextCount);
      onLikeChange?.(project.id, nextLiked, nextCount);
    } catch {
      onToast?.({ type: 'err', text: 'Network error while updating like.' });
    } finally {
      setLikeBusy(false);
    }
  };

  const handleToggleBookmark = async () => {
    if (!isAuthenticated) {
      onToast?.({ type: 'err', text: 'Sign in to bookmark projects to your saved list.' });
      return;
    }
    if (bookmarkBusy) return;
    setBookmarkBusy(true);
    try {
      const res = await fetch(`/api/teams/projects/${project.id}/bookmark`, { method: 'POST' });
      const json = (await res.json()) as {
        bookmarked?: boolean;
        bookmarksCount?: number;
        error?: string;
      };
      if (!res.ok) {
        onToast?.({ type: 'err', text: json.error || 'Could not update bookmark.' });
        return;
      }
      const nextSaved = Boolean(json.bookmarked);
      const nextCount = json.bookmarksCount ?? bookmarksCount;
      setBookmarked(nextSaved);
      setBookmarksCount(nextCount);
      onBookmarkChange?.(project.id, nextSaved, nextCount);
      onToast?.({
        type: 'ok',
        text: nextSaved ? 'Project saved to bookmarks.' : 'Removed from saved projects.',
      });
    } catch {
      onToast?.({ type: 'err', text: 'Network error while updating bookmark.' });
    } finally {
      setBookmarkBusy(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/teams/projects/${project.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: project.title,
          text: `Check out "${project.title}" built on BTech Corner!`,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      onToast?.({ type: 'ok', text: 'Project showcase link copied to clipboard.' });
    } catch {
      try {
        await navigator.clipboard.writeText(shareUrl);
        onToast?.({ type: 'ok', text: 'Project link copied to clipboard.' });
      } catch {
        onToast?.({ type: 'err', text: 'Copy link manually from the project page.' });
      }
    }
  };

  return (
    <article className="liquid-card liquid-card-hover group flex h-full flex-col overflow-hidden">
      {/* Thumbnail Banner */}
      <Link
        href={`/teams/projects/${project.id}`}
        className="relative block aspect-[16/9] w-full overflow-hidden border-b border-[var(--glass-stroke)] bg-gradient-to-br from-[var(--accent-soft)] via-[var(--glass-surface-subtle)] to-[var(--ambient-violet)]"
      >
        {thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbUrl}
            alt={`${project.title} preview thumbnail`}
            className="liquid-img-zoom h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--glass-surface-strong)] text-[var(--accent)] shadow-[var(--glass-highlight)]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--accent)]">
              {project.category}
            </p>
          </div>
        )}

        {/* Top Corner Badges */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <span
            className={cn(
              'rounded-full border px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-md',
              statusBadge.className,
            )}
          >
            {statusBadge.label}
          </span>
          {project.isFeatured && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/85 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
              <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Featured</span>
            </span>
          )}
        </div>
      </Link>

      {/* Body */}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
            {project.category}
          </span>
          {project.teamId && project.teamUsername ? (
            <Link
              href={`/teams/${project.teamId}`}
              className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)]"
            >
              <Users className="h-3 w-3" aria-hidden="true" />
              <span>{project.teamUsername}</span>
            </Link>
          ) : (
            <span className="text-[11px] text-[var(--text-muted)]">{project.ownerName}</span>
          )}
        </div>

        <Link href={`/teams/projects/${project.id}`} className="mt-3 block">
          <h3 className="line-clamp-2 font-serif text-xl font-medium leading-snug text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)]">
            {project.title}
          </h3>
        </Link>

        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          {project.description}
        </p>

        {/* Technologies */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {project.technologies.slice(0, 4).map((tech) => (
            <span
              key={tech}
              className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
            >
              {tech}
            </span>
          ))}
          {project.technologies.length > 4 && (
            <span className="rounded-full border border-[var(--glass-stroke)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
              +{project.technologies.length - 4}
            </span>
          )}
        </div>

        {/* External Quick Links */}
        {(project.githubUrl || project.liveUrl) && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {project.githubUrl && (
              <a
                href={project.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                <Code2 className="h-3 w-3" aria-hidden="true" />
                <span>Code</span>
              </a>
            )}
            {project.liveUrl && (
              <a
                href={project.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)] hover:opacity-90"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                <span>Live</span>
              </a>
            )}
          </div>
        )}

        {/* Footer Interactions & Metrics */}
        <div className="mt-auto pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--glass-stroke)] pt-3">
            <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1" title="Unique views">
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{project.viewsCount}</span>
              </span>

              <button
                type="button"
                disabled={likeBusy}
                onClick={handleToggleLike}
                aria-label={liked ? 'Unlike project' : 'Like project'}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-1 transition-colors',
                  liked
                    ? 'bg-rose-500/12 font-semibold text-rose-600 dark:text-rose-400'
                    : 'hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]',
                )}
              >
                <Heart className={cn('h-3.5 w-3.5', liked && 'fill-current')} aria-hidden="true" />
                <span>{likesCount}</span>
              </button>

              <Link
                href={`/teams/projects/${project.id}#comments`}
                className="inline-flex items-center gap-1 rounded-full px-1.5 py-1 hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]"
                title="View comments"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{project.commentsCount}</span>
              </Link>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={bookmarkBusy}
                onClick={handleToggleBookmark}
                aria-label={bookmarked ? 'Remove project bookmark' : 'Bookmark project'}
                title={bookmarked ? `Saved (${bookmarksCount})` : 'Bookmark'}
                className={cn(
                  'inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors',
                  bookmarked
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]',
                )}
              >
                <Bookmark
                  className={cn('h-3.5 w-3.5', bookmarked && 'fill-current')}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share project"
                title="Share project link"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--glass-stroke)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {project.viewerCanEdit && onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(project)}
                  aria-label="Edit project"
                  title="Edit project"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--glass-stroke)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}

              {project.viewerCanEdit && onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(project)}
                  aria-label="Delete project"
                  title="Delete project"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-red-500/30 bg-red-500/8 text-red-600 transition-colors hover:bg-red-500/15 dark:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
