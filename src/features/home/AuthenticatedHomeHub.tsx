import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  ChevronRight,
  MessageSquare,
  Rocket,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { getApprovedResources } from '@/data/platform';
import { getVisibleEventsForViewer } from '@/lib/events-opportunities';
import { getEventPermissions } from '@/lib/events-rbac';
import { getSocialCommunityFeed } from '@/lib/social-feed';
import { getStudentDashboardData } from '@/lib/supabase/session';
import type { AuthenticatedContext } from '@/types/auth';

const QUICK_ACCESS_CARDS = [
  {
    label: 'Study Hub',
    desc: 'Notes & PYQs',
    href: '/resources',
    icon: BookOpen,
  },
  {
    label: 'Community',
    desc: 'Campus & India',
    href: '/community',
    icon: MessageSquare,
  },
  {
    label: 'Teams',
    desc: 'Projects & clubs',
    href: '/teams',
    icon: Rocket,
  },
  {
    label: 'Events',
    desc: 'Fests & hacks',
    href: '/events',
    icon: Calendar,
  },
] as const;

export async function AuthenticatedHomeHub({ ctx }: { ctx: AuthenticatedContext }) {
  const [resources, feedResult, eventsResult, dashData] = await Promise.all([
    getApprovedResources(ctx, 3).catch(() => []),
    getSocialCommunityFeed({
      viewerUserId: ctx.userId,
      viewerCollegeId: ctx.college.id,
      feedScope: 'college',
      limit: 3,
    }).catch(() => ({ posts: [] })),
    getEventPermissions(ctx)
      .then((perms) => getVisibleEventsForViewer(ctx, perms, { timeframe: 'upcoming' }))
      .catch(() => ({ items: [] })),
    getStudentDashboardData(ctx).catch(() => null),
  ]);

  const firstName = ctx.profile.fullName.split(' ')[0] || ctx.profile.fullName;
  const previewPosts = feedResult.posts.slice(0, 2);
  const previewEvents = eventsResult.items.slice(0, 2);
  const unreadCount = dashData
    ? dashData.notifications.filter((n) => !n.isRead).length
    : 0;

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-5 px-4 pt-4 pb-8 sm:space-y-6 sm:px-6 sm:pt-6 lg:px-8">
      {/* 1. Compact Welcome Header with Student Avatar & Notification Shortcut */}
      <section className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5 shadow-xs sm:p-5">
        <Link href="/profile" className="flex min-w-0 items-center gap-3">
          <UserAvatar
            name={ctx.profile.fullName}
            avatarUrl={ctx.profile.avatarUrl}
            size="md"
          />
          <div className="min-w-0">
            <p className="truncate font-mono text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
              {ctx.college.shortName} · {ctx.branch.shortName}
            </p>
            <h1 className="truncate font-serif text-[22px] leading-tight font-medium text-[var(--text-primary)] sm:text-2xl">
              Hi, {firstName}
            </h1>
            <p className="truncate text-xs text-[var(--text-secondary)]">
              {ctx.semester.label}
            </p>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/dashboard/upload"
            className="hidden h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-foreground)] transition-opacity hover:opacity-90 sm:inline-flex"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload</span>
          </Link>
          <Link
            href="/notifications"
            aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
          >
            <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Link>
        </div>
      </section>

      {/* 2. Compact Universal Search Bar */}
      <section aria-label="Search Study Hub">
        <form action="/resources" method="get" role="search" className="relative">
          <input type="hidden" name="scope" value="all" />
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            name="q"
            placeholder="Search notes, PYQs..."
            aria-label="Search BTech Corner resources"
            className="liquid-input h-12 w-full rounded-2xl pr-24 pl-10 text-[15px]"
          />
          <button
            type="submit"
            className="absolute top-1/2 right-1.5 inline-flex h-9 -translate-y-1/2 items-center rounded-xl bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-foreground)]"
          >
            Search
          </button>
        </form>
      </section>

      {/* 3. Quick-Access Shortcuts (2 cols mobile, 4 cols desktop) */}
      <section aria-label="Quick Access" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {QUICK_ACCESS_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="flex min-h-[82px] flex-col items-start gap-2 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5 shadow-xs transition-colors active:scale-[0.98] hover:border-[var(--accent-border)] min-[420px]:flex-row min-[420px]:items-center min-[420px]:gap-3"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] min-[420px]:h-10 min-[420px]:w-10">
                <Icon className="h-[18px] w-[18px] min-[420px]:h-5 min-[420px]:w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 w-full">
                <p className="truncate text-[15px] font-semibold leading-tight text-[var(--text-primary)]">
                  {card.label}
                </p>
                <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                  {card.desc}
                </p>
              </div>
            </Link>
          );
        })}
      </section>

      {/* 4. Compact Two-Column Student Metrics (only real database counts) */}
      {dashData && (
        <section aria-label="Your Activity" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Link
            href="/dashboard/uploads"
            className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5 transition-colors hover:border-[var(--accent-border)]"
          >
            <p className="text-xs font-medium text-[var(--text-secondary)]">Approved Notes</p>
            <p className="mt-1 font-serif text-2xl font-medium tabular-nums text-[var(--text-primary)]">
              {dashData.contributions.approvedCount}
            </p>
          </Link>
          <Link
            href="/dashboard/bookmarks"
            className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5 transition-colors hover:border-[var(--accent-border)]"
          >
            <p className="text-xs font-medium text-[var(--text-secondary)]">Saved Bookmarks</p>
            <p className="mt-1 font-serif text-2xl font-medium tabular-nums text-[var(--text-primary)]">
              {dashData.bookmarks.length}
            </p>
          </Link>
          <Link
            href="/dashboard/uploads"
            className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5 transition-colors hover:border-[var(--accent-border)]"
          >
            <p className="text-xs font-medium text-[var(--text-secondary)]">Pending Review</p>
            <p className="mt-1 font-serif text-2xl font-medium tabular-nums text-[var(--text-primary)]">
              {dashData.contributions.pendingCount}
            </p>
          </Link>
          <Link
            href="/dashboard"
            className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5 transition-colors hover:border-[var(--accent-border)]"
          >
            <p className="text-xs font-medium text-[var(--text-secondary)]">Helpful Votes</p>
            <p className="mt-1 font-serif text-2xl font-medium tabular-nums text-[var(--text-primary)]">
              {dashData.contributions.helpfulVotes}
            </p>
          </Link>
        </section>
      )}

      {/* 5. Latest 3 Approved Study Resources (single column mobile) */}
      <section aria-label="Latest Approved Resources" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold leading-tight text-[var(--text-primary)]">
            Latest Study Resources
          </h2>
          <Link
            href="/resources?scope=all"
            className="inline-flex min-h-9 shrink-0 items-center gap-0.5 text-[13px] font-semibold text-[var(--accent)] hover:underline"
          >
            <span>View All Resources</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {resources.length === 0 ? (
          <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 text-sm text-[var(--text-secondary)]">
            No approved resources available yet.{' '}
            <Link href="/dashboard/upload" className="font-semibold text-[var(--accent)]">
              Upload the first one
            </Link>
            .
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            {resources.map((item) => (
              <Link
                key={item.id}
                href={`/resources/${encodeURIComponent(item.id)}`}
                className="flex flex-col justify-between rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 transition-colors active:scale-[0.99] hover:border-[var(--accent-border)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-xs font-semibold uppercase text-[var(--accent)]">
                      {item.category}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-[var(--text-muted)]">
                      Sem {item.semester}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[15px] leading-snug font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </p>
                </div>
                <p className="mt-2 truncate text-xs text-[var(--text-secondary)]">
                  {item.subject} · {item.downloadCount} downloads
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 6 & 7. My College Feed + Upcoming Events Preview */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section aria-label="My College Feed Preview" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold leading-tight text-[var(--text-primary)]">
              My College Feed
            </h2>
            <Link
              href="/community"
              className="inline-flex min-h-9 shrink-0 items-center gap-0.5 text-[13px] font-semibold text-[var(--accent)] hover:underline"
            >
              <span>Open Feed</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {previewPosts.length === 0 ? (
            <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 text-sm text-[var(--text-secondary)]">
              No posts in {ctx.college.shortName} yet.{' '}
              <Link href="/community" className="font-semibold text-[var(--accent)]">
                Start the conversation
              </Link>
              .
            </div>
          ) : (
            <div className="space-y-2.5">
              {previewPosts.map((post) => (
                <Link
                  key={post.id}
                  href={`/community/${encodeURIComponent(post.id)}`}
                  className="block rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 transition-colors active:scale-[0.99] hover:border-[var(--accent-border)]"
                >
                  <p className="line-clamp-1 text-[15px] font-semibold text-[var(--text-primary)]">
                    {post.title}
                  </p>
                  <p className="mt-1 line-clamp-2 text-sm leading-snug text-[var(--text-secondary)]">
                    {post.body}
                  </p>
                  <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
                    {post.authorName} · {post.likesCount} likes · {post.replyCount} replies
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section aria-label="Upcoming Events Preview" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold leading-tight text-[var(--text-primary)]">
              Upcoming Events
            </h2>
            <Link
              href="/events"
              className="inline-flex min-h-9 shrink-0 items-center gap-0.5 text-[13px] font-semibold text-[var(--accent)] hover:underline"
            >
              <span>See Events</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {previewEvents.length === 0 ? (
            <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 text-sm text-[var(--text-secondary)]">
              No upcoming events published right now.
            </div>
          ) : (
            <div className="space-y-2.5">
              {previewEvents.map((ev) => (
                <Link
                  key={ev.id}
                  href="/events"
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 transition-colors hover:border-[var(--accent-border)]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                      {ev.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                      {ev.organizerName} · {ev.startDate}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 font-mono text-xs font-semibold uppercase text-[var(--accent)]">
                    {ev.eventType.replace('_', ' ')}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 8. Compact SHREE AI Shortcut */}
      <section aria-label="SHREE AI Shortcut">
        <Link
          href="/ai-assistant"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 shadow-xs transition-colors active:scale-[0.99] hover:opacity-95"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-[var(--text-primary)]">
                Ask SHREE AI
              </p>
              <p className="truncate text-xs text-[var(--text-secondary)]">
                Find notes, explain topics &amp; debug code in Hinglish or English
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
