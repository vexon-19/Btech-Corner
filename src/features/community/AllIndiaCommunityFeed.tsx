'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  Bookmark,
  Building2,
  Code2,
  ExternalLink,
  Flag,
  Globe2,
  Heart,
  ImagePlus,
  MessageSquare,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trophy,
  Video,
  X,
} from 'lucide-react';
import type {
  DiscussionFeedScope,
  DiscussionThreadItem,
  SocialPostCategory,
} from '@/types/community';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { IdentityBadge } from '@/components/ui/IdentityBadge';
import { cn } from '@/lib/utils';

interface AllIndiaCommunityFeedProps {
  initialScope: DiscussionFeedScope;
  initialPosts: DiscussionThreadItem[];
  viewer: {
    userId: string;
    fullName: string;
    collegeName: string;
    collegeShortName: string;
    branchName: string;
  } | null;
  schemaLegacy?: boolean;
  capabilityStatus?: 'ready' | 'missing_schema' | 'unavailable';
  missingItems?: string[];
  diagnosticMessage?: string | null;
}

const POST_CATEGORIES: { id: 'all' | SocialPostCategory; label: string }[] = [
  { id: 'all', label: 'All Posts' },
  { id: 'general', label: 'General' },
  { id: 'project', label: 'Projects' },
  { id: 'achievement', label: 'Achievements' },
  { id: 'event', label: 'Events' },
];

export function AllIndiaCommunityFeed({
  initialScope,
  initialPosts,
  viewer,
  schemaLegacy = false,
  capabilityStatus,
  missingItems = [],
  diagnosticMessage = null,
}: AllIndiaCommunityFeedProps) {
  const resolvedCapabilityStatus =
    capabilityStatus ?? (schemaLegacy ? 'missing_schema' : 'ready');
  const [scope, setScope] = useState<DiscussionFeedScope>(initialScope);
  const [category, setCategory] = useState<'all' | SocialPostCategory>('all');
  const [search, setSearch] = useState('');
  const [posts, setPosts] = useState<DiscussionThreadItem[]>(initialPosts);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialPosts.length >= 20);
  const [composerOpen, setComposerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Composer state
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [postScope, setPostScope] = useState<DiscussionFeedScope>(initialScope);
  const [postCategory, setPostCategory] = useState<SocialPostCategory>('general');
  const [projectUrl, setProjectUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [hashtagsRaw, setHashtagsRaw] = useState('');
  const [techTagsRaw, setTechTagsRaw] = useState('');
  const [mediaPaths, setMediaPaths] = useState<string[]>([]);
  const [videoPath, setVideoPath] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const fetchFeed = async (opts: {
    nextScope: DiscussionFeedScope;
    nextCategory: 'all' | SocialPostCategory;
    nextSearch: string;
    append?: boolean;
  }) => {
    if (opts.append) setLoadingMore(true);
    else setLoading(true);
    try {
      const qs = new URLSearchParams({
        feedScope: opts.nextScope,
        limit: '20',
        offset: opts.append ? String(posts.length) : '0',
      });
      if (opts.nextCategory !== 'all') qs.set('category', opts.nextCategory);
      if (opts.nextSearch.trim()) qs.set('q', opts.nextSearch.trim());
      const res = await fetch(`/api/community/discussions?${qs.toString()}`, { cache: 'no-store' });
      const json = (await res.json()) as { posts?: DiscussionThreadItem[] };
      const fetched = json.posts ?? [];
      setHasMore(fetched.length >= 20);
      setPosts((prev) => (opts.append ? [...prev, ...fetched] : fetched));
    } catch {
      showToast('Unable to refresh feed right now.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const handleScopeSwitch = (nextScope: DiscussionFeedScope) => {
    if (nextScope === 'college' && !viewer) {
      showToast('Sign in to view your My College Feed.');
      return;
    }
    setScope(nextScope);
    setPostScope(nextScope);
    void fetchFeed({ nextScope, nextCategory: category, nextSearch: search });
  };

  const handleCategorySwitch = (nextCat: 'all' | SocialPostCategory) => {
    setCategory(nextCat);
    void fetchFeed({ nextScope: scope, nextCategory: nextCat, nextSearch: search });
  };

  const handleMediaUpload = async (file: File, kind: 'image' | 'video') => {
    setUploadingMedia(true);
    setComposerError(null);
    try {
      const fd = new FormData();
      fd.set('file', file);
      fd.set('kind', kind);
      const res = await fetch('/api/community/media', { method: 'POST', body: fd });
      const json = (await res.json()) as { path?: string; error?: string };
      if (!res.ok || !json.path) {
        setComposerError(json.error || 'Media upload failed.');
        return;
      }
      if (kind === 'video') setVideoPath(json.path);
      else setMediaPaths((prev) => [...prev.slice(0, 5), json.path!]);
    } catch {
      setComposerError('Network error uploading media.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposerError(null);
    setSubmitting(true);
    try {
      const hashtags = hashtagsRaw
        .split(/[,\s]+/)
        .map((t) => t.replace(/^#+/, '').trim())
        .filter(Boolean)
        .slice(0, 12);
      const techTags = techTagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12);

      const res = await fetch('/api/community/discussions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          body,
          postKind: postCategory === 'project' ? 'study_group' : 'discussion',
          feedScope: postScope,
          postCategory,
          isCrossBranch: postScope === 'india',
          projectUrl,
          githubUrl,
          hashtags,
          techTags,
          mediaPaths,
          videoPath,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setComposerError(json.error || 'Could not publish post.');
        return;
      }
      setTitle('');
      setBody('');
      setProjectUrl('');
      setGithubUrl('');
      setHashtagsRaw('');
      setTechTagsRaw('');
      setMediaPaths([]);
      setVideoPath(null);
      setComposerOpen(false);
      showToast(
        postScope === 'india'
          ? 'Published to the India Engineering Feed!'
          : 'Published to My College Feed!',
      );
      setScope(postScope);
      await fetchFeed({ nextScope: postScope, nextCategory: category, nextSearch: search });
    } catch {
      setComposerError('Network error publishing post.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    if (!viewer) {
      showToast('Sign in to like posts.');
      return;
    }
    const res = await fetch(`/api/community/discussions/${encodeURIComponent(postId)}/like`, {
      method: 'POST',
    });
    const json = (await res.json()) as { liked?: boolean; likesCount?: number; error?: string };
    if (!res.ok) {
      showToast(json.error || 'Could not like post.');
      return;
    }
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              viewerHasLiked: Boolean(json.liked),
              likesCount: json.likesCount ?? p.likesCount ?? 0,
            }
          : p,
      ),
    );
  };

  const handleToggleBookmark = async (postId: string) => {
    if (!viewer) {
      showToast('Sign in to bookmark posts.');
      return;
    }
    const res = await fetch(`/api/community/discussions/${encodeURIComponent(postId)}/bookmark`, {
      method: 'POST',
    });
    const json = (await res.json()) as {
      bookmarked?: boolean;
      bookmarksCount?: number;
      error?: string;
    };
    if (!res.ok) {
      showToast(json.error || 'Could not save bookmark.');
      return;
    }
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              viewerHasBookmarked: Boolean(json.bookmarked),
              bookmarksCount: json.bookmarksCount ?? p.bookmarksCount ?? 0,
            }
          : p,
      ),
    );
  };

  const handleShare = async (postId: string) => {
    const url = `${window.location.origin}/community/${encodeURIComponent(postId)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Post link copied!');
    } catch {
      showToast(url);
    }
  };

  const formatAgo = (iso: string) => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return 'Recent';
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(parsed);
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="status"
          className="fixed left-4 right-4 bottom-24 z-50 rounded-full border border-[var(--accent-border)] bg-[var(--glass-surface-strong)] px-4 py-2 text-center text-xs font-medium text-[var(--text-primary)] shadow-lg backdrop-blur-xl sm:left-auto sm:right-6 sm:w-auto sm:text-left"
        >
          {toast}
        </div>
      )}

      {resolvedCapabilityStatus === 'missing_schema' && (
        <div
          role="status"
          className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300"
        >
          <p className="font-semibold">
            India Network database setup is incomplete.
          </p>
          <p className="mt-1">
            Apply the repaired <code>0014_all_india_network.sql</code> (and{' '}
            <code>0015_complete_security_hardening.sql</code>) in Supabase SQL Editor to enable
            all Community features.
            {missingItems.length > 0 && (
              <>
                {' '}
                Missing objects detected:{' '}
                <span className="font-mono text-[11px]">{missingItems.join(', ')}</span>.
              </>
            )}
          </p>
        </div>
      )}

      {resolvedCapabilityStatus === 'unavailable' && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300"
        >
          {diagnosticMessage ||
            'The Supabase database is temporarily unreachable. Please retry in a moment.'}
        </div>
      )}

      {/* Feed Switcher + Search + Compose Bar */}
      <div className="space-y-3">
        <div className="liquid-card space-y-3 p-3.5 sm:space-y-4 sm:p-5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
            <div className="flex w-full rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-1 sm:inline-flex sm:w-auto">
              <button
                type="button"
                onClick={() => handleScopeSwitch('college')}
                className={cn(
                  'inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition sm:flex-none sm:px-4',
                  scope === 'college'
                    ? 'bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] text-[var(--accent-foreground)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">My College Feed</span>
              </button>
              <button
                type="button"
                onClick={() => handleScopeSwitch('india')}
                className={cn(
                  'inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition sm:flex-none sm:px-4',
                  scope === 'india'
                    ? 'bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] text-[var(--accent-foreground)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <Globe2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">India Feed</span>
              </button>
            </div>

            {viewer ? (
              <button
                type="button"
                onClick={() => setComposerOpen((prev) => !prev)}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold text-[var(--accent-foreground)] shadow-[0_6px_18px_-6px_var(--accent-glow)] sm:w-auto"
              >
                {composerOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                <span>{composerOpen ? 'Close Composer' : 'Create Post'}</span>
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-5 text-xs font-semibold text-[var(--accent)] sm:w-auto"
              >
                Sign in to Post
              </Link>
            )}
          </div>

          <div className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
            {POST_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleCategorySwitch(c.id)}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition sm:px-3 sm:py-1 sm:font-medium',
                  category === c.id
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Compact Separate Search Section */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchFeed({ nextScope: scope, nextCategory: category, nextSearch: search });
          }}
          className="relative"
          role="search"
          aria-label="Search community posts"
        >
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search posts, projects, topics..."
            className="liquid-input h-10 w-full rounded-2xl pr-4 pl-9 text-xs"
          />
        </form>
      </div>

      {/* Rich Post Composer */}
      {composerOpen && viewer && (
        <form onSubmit={(e) => void handleCreatePost(e)} className="liquid-card space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Share with {postScope === 'india' ? 'Engineering Students Across India' : viewer.collegeShortName}
            </h2>
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPostScope('college')}
                className={cn(
                  'rounded-full border px-3 py-1 font-medium',
                  postScope === 'college'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] text-[var(--text-secondary)]',
                )}
              >
                My College Only
              </button>
              <button
                type="button"
                onClick={() => setPostScope('india')}
                className={cn(
                  'rounded-full border px-3 py-1 font-medium',
                  postScope === 'india'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] text-[var(--text-secondary)]',
                )}
              >
                All-India Feed
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(['general', 'project', 'achievement', 'event'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setPostCategory(cat)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-semibold capitalize',
                  postCategory === cat
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          {composerError && (
            <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {composerError}
            </p>
          )}

          <input
            type="text"
            required
            minLength={6}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Post headline (e.g. Built an open-source campus attendance tracker)"
            className="liquid-input h-11 w-full px-3.5 text-sm"
          />

          <textarea
            rows={4}
            required
            minLength={12}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Share your learning experience, technical update, hackathon win, or question..."
            className="liquid-input w-full px-3.5 py-2.5 text-sm"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="url"
              value={projectUrl}
              onChange={(e) => setProjectUrl(e.target.value)}
              placeholder="Live project / demo URL (optional)"
              className="liquid-input h-10 w-full px-3 text-xs"
            />
            <input
              type="url"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              placeholder="GitHub repo URL (optional)"
              className="liquid-input h-10 w-full px-3 text-xs"
            />
            <input
              type="text"
              value={hashtagsRaw}
              onChange={(e) => setHashtagsRaw(e.target.value)}
              placeholder="Hashtags (e.g. #SIH2026 #NextJS)"
              className="liquid-input h-10 w-full px-3 text-xs"
            />
            <input
              type="text"
              value={techTagsRaw}
              onChange={(e) => setTechTagsRaw(e.target.value)}
              placeholder="Tech tags comma-separated (e.g. React, Python)"
              className="liquid-input h-10 w-full px-3 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 py-1.5 text-xs font-medium hover:border-[var(--accent)]">
                <ImagePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Add Image ({mediaPaths.length}/6)</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleMediaUpload(f, 'image');
                  }}
                />
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 py-1.5 text-xs font-medium hover:border-[var(--accent)]">
                <Video className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>{videoPath ? 'Video attached' : 'Add Video'}</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleMediaUpload(f, 'video');
                  }}
                />
              </label>
              {uploadingMedia && <span className="text-xs text-[var(--text-muted)]">Uploading...</span>}
            </div>

            <button
              type="submit"
              disabled={submitting || uploadingMedia}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-6 text-xs font-semibold text-[var(--accent-foreground)] shadow-[0_6px_18px_-6px_var(--accent-glow)] disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish Post'}
            </button>
          </div>
        </form>
      )}

      {/* Feed Cards */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="liquid-skeleton h-44 rounded-3xl" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="liquid-card p-10 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[var(--accent)]" aria-hidden="true" />
          <h3 className="mt-3 font-serif text-xl font-medium text-[var(--text-primary)]">
            {scope === 'college'
              ? 'No posts in your college feed yet'
              : 'No posts matched this filter on India Feed'}
          </h3>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Start the conversation with a project showcase, achievement, event update, or technical
            question.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const profileHref = post.authorUsername
              ? `/@${post.authorUsername}`
              : `/u/${post.authorId}`;
            return (
              <article key={post.id} className="liquid-card space-y-4 p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Link href={profileHref}>
                      <UserAvatar
                        name={post.authorName}
                        avatarUrl={post.authorAvatarUrl}
                        size="md"
                      />
                    </Link>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={profileHref}
                          className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                        >
                          {post.authorName}
                        </Link>
                        <IdentityBadge
                          isSuperAdmin={post.authorIsVerifiedSuperAdmin}
                          isCollegeRep={post.authorIsVerifiedRep}
                          size="xs"
                        />
                        {post.authorIsVerified && (
                          <BadgeCheck
                            className="h-3.5 w-3.5 text-emerald-500"
                            aria-label="Verified student"
                          />
                        )}
                        {post.authorUsername && (
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            @{post.authorUsername}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        {post.collegeShortName || post.collegeName || 'Engineering Campus'}
                        {post.authorBranchShortName ? ` · ${post.authorBranchShortName}` : ''}
                        {' · '}
                        {formatAgo(post.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                      {post.postCategory === 'achievement' && <Trophy className="h-3 w-3" />}
                      {post.postCategory === 'project' && <Code2 className="h-3 w-3" />}
                      {post.postCategory || 'general'}
                    </span>
                    <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                      {post.feedScope === 'india' ? 'India' : 'College'}
                    </span>
                  </div>
                </div>

                <div>
                  <Link href={`/community/${encodeURIComponent(post.id)}`}>
                    <h3 className="text-lg font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]">
                      {post.title}
                    </h3>
                  </Link>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                    {post.body}
                  </p>
                </div>

                {post.mediaPaths && post.mediaPaths.length > 0 && (
                  <div
                    className={cn(
                      'grid gap-2',
                      post.mediaPaths.length === 1 ? 'grid-cols-1' : 'grid-cols-2',
                    )}
                  >
                    {post.mediaPaths.map((p) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={p}
                        src={`/api/network/media?path=${encodeURIComponent(p)}`}
                        alt="Post attachment"
                        className="max-h-80 w-full rounded-2xl border border-[var(--glass-stroke)] object-cover"
                      />
                    ))}
                  </div>
                )}

                {post.videoPath && (
                  <video
                    controls
                    preload="metadata"
                    src={`/api/network/media?path=${encodeURIComponent(post.videoPath)}`}
                    className="max-h-80 w-full rounded-2xl border border-[var(--glass-stroke)] bg-black/80"
                  />
                )}

                {(post.projectUrl || post.githubUrl) && (
                  <div className="flex flex-wrap gap-2">
                    {post.projectUrl && (
                      <a
                        href={post.projectUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent)]"
                      >
                        <ExternalLink className="h-3 w-3" /> Live Project
                      </a>
                    )}
                    {post.githubUrl && (
                      <a
                        href={post.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-primary)]"
                      >
                        <Code2 className="h-3 w-3" /> GitHub Repo
                      </a>
                    )}
                  </div>
                )}

                {((post.hashtags?.length ?? 0) > 0 || (post.techTags?.length ?? 0) > 0) && (
                  <div className="flex flex-wrap gap-1.5">
                    {post.hashtags?.map((tag) => (
                      <span
                        key={`h-${tag}`}
                        className="text-xs font-medium text-[var(--accent)]"
                      >
                        #{tag}
                      </span>
                    ))}
                    {post.techTags?.map((tech) => (
                      <span
                        key={`t-${tech}`}
                        className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 text-[10px] text-[var(--text-secondary)]"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--glass-stroke)] pt-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleToggleLike(post.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition',
                        post.viewerHasLiked
                          ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <Heart
                        className={cn('h-3.5 w-3.5', post.viewerHasLiked && 'fill-current')}
                      />
                      <span>{post.likesCount ?? 0}</span>
                    </button>
                    <Link
                      href={`/community/${encodeURIComponent(post.id)}`}
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium text-[var(--text-secondary)] transition hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>{post.replyCount} Replies</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleToggleBookmark(post.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition',
                        post.viewerHasBookmarked
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <Bookmark
                        className={cn('h-3.5 w-3.5', post.viewerHasBookmarked && 'fill-current')}
                      />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShare(post.id)}
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium text-[var(--text-secondary)] transition hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Share</span>
                    </button>
                  </div>

                  <Link
                    href={`/report-bug?category=Community+%2F+Discussions&title=${encodeURIComponent(`Flagged post: ${post.id}`)}`}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-amber-600"
                  >
                    <Flag className="h-3 w-3" /> Report
                  </Link>
                </div>
              </article>
            );
          })}

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() =>
                  void fetchFeed({
                    nextScope: scope,
                    nextCategory: category,
                    nextSearch: search,
                    append: true,
                  })
                }
                className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-6 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                {loadingMore ? 'Loading...' : 'Load More Posts'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
