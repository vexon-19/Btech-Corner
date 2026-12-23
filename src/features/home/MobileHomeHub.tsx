import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronRight,
  Lock,
  MessageSquare,
  Rocket,
  Search,
  Sparkles,
} from 'lucide-react';
import { getApprovedResources } from '@/data/platform';
import { getVisibleEventsForViewer } from '@/lib/events-opportunities';
import { getEventPermissions } from '@/lib/events-rbac';
import { getSocialCommunityFeed } from '@/lib/social-feed';
import { getAuthenticatedContext } from '@/lib/supabase/session';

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

export async function MobileHomeHub() {
  const ctx = await getAuthenticatedContext();

  const [resources, feedResult, eventsResult] = ctx
    ? await Promise.all([
        getApprovedResources(ctx, 3).catch(() => []),
        getSocialCommunityFeed({
          viewerUserId: ctx.userId,
          viewerCollegeId: ctx.college.id,
          feedScope: 'college',
          limit: 2,
        }).catch(() => ({ posts: [] })),
        getEventPermissions(ctx)
          .then((perms) => getVisibleEventsForViewer(ctx, perms, { timeframe: 'upcoming' }))
          .catch(() => ({ items: [] })),
      ])
    : [[], { posts: [] }, { items: [] }];

  const firstName = ctx?.profile.fullName.split(' ')[0] || null;
  const collegeShort = ctx?.college.shortName || null;
  const previewPosts = feedResult.posts.slice(0, 2);
  const previewEvents = eventsResult.items.slice(0, 2);

  return (
    <div className="space-y-5 px-4 pt-3.5 pb-5 md:hidden">
      {/* 1. Compact Welcome Section */}
      <section className="space-y-1.5">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
          {collegeShort ? `${collegeShort} · BTech Corner` : 'BTech Corner'}
        </p>
        <h1 className="font-serif text-[26px] leading-[1.18] font-medium text-[var(--text-primary)]">
          {firstName ? `Welcome back, ${firstName}.` : 'Your campus, simplified.'}
        </h1>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          {ctx
            ? 'Jump straight to notes, peers, teams, or campus events.'
            : 'Notes, community, teams, events, and SHREE AI in one app.'}
        </p>
        {!ctx && (
          <div className="flex gap-2.5 pt-2">
            <Link
              href="/login"
              className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-sm font-semibold text-[var(--text-primary)]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-foreground)]"
            >
              Get Started
            </Link>
          </div>
        )}
      </section>

      {/* 2. Prominent Universal Search */}
      <section aria-label="Universal Search">
        <form
          action="/resources"
          method="get"
          role="search"
          className="relative"
        >
          <input type="hidden" name="scope" value="all" />
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            name="q"
            placeholder={
              ctx
                ? 'Search notes, PYQs...'
                : 'Search notes, PYQs...'
            }
            aria-label="Search BTech Corner resources"
            className="liquid-input h-12 w-full rounded-2xl pr-20 pl-10 text-[15px]"
          />
          <button
            type="submit"
            className="absolute top-1/2 right-1.5 inline-flex h-9 -translate-y-1/2 items-center rounded-xl bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-foreground)]"
          >
            Search
          </button>
        </form>
      </section>

      {/* 3. Four Quick-Access Cards */}
      <section aria-label="Quick Access" className="grid grid-cols-2 gap-3">
        {QUICK_ACCESS_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="flex min-h-[84px] flex-col items-start gap-2 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5 shadow-xs transition-colors active:scale-[0.98] hover:border-[var(--accent-border)] min-[420px]:flex-row min-[420px]:items-center min-[420px]:gap-3"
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

      {/* 4. Latest 3 Approved Resources */}
      <section aria-label="Latest Approved Resources" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold leading-tight text-[var(--text-primary)]">
            Latest Study Resources
          </h2>
          <Link
            href="/resources?scope=all"
            className="inline-flex min-h-9 shrink-0 items-center gap-0.5 text-[13px] font-semibold text-[var(--accent)]"
          >
            <span>View All</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {!ctx ? (
          <Link
            href="/login?next=/resources"
            className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Lock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Sign in to unlock Study Hub
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Notes, PYQs &amp; lab files for your branch.
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          </Link>
        ) : resources.length === 0 ? (
          <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 text-sm text-[var(--text-secondary)]">
            No approved resources available yet.{' '}
            <Link href="/dashboard/upload" className="font-semibold text-[var(--accent)]">
              Upload the first one
            </Link>
            .
          </div>
        ) : (
          <div className="space-y-2.5">
            {resources.map((item) => (
              <Link
                key={item.id}
                href={`/resources/${encodeURIComponent(item.id)}`}
                className="block rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 transition-colors active:scale-[0.99] hover:border-[var(--accent-border)]"
              >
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
                <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">
                  {item.subject} · {item.downloadCount} downloads
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 5. My College Feed Preview */}
      <section aria-label="My College Feed Preview" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold leading-tight text-[var(--text-primary)]">
            My College Feed
          </h2>
          <Link
            href="/community"
            className="inline-flex min-h-9 shrink-0 items-center gap-0.5 text-[13px] font-semibold text-[var(--accent)]"
          >
            <span>Open Feed</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {!ctx ? (
          <Link
            href="/login?next=/community"
            className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 text-sm"
          >
            <span className="text-[var(--text-secondary)]">
              Sign in to see posts and discussions from your campus.
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          </Link>
        ) : previewPosts.length === 0 ? (
          <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 text-sm text-[var(--text-secondary)]">
            No posts in {collegeShort} yet.{' '}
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
                className="block rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 transition-colors active:scale-[0.99]"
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

      {/* 6. Upcoming Events Preview */}
      <section aria-label="Upcoming Events Preview" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold leading-tight text-[var(--text-primary)]">
            Upcoming Events
          </h2>
          <Link
            href="/events"
            className="inline-flex min-h-9 shrink-0 items-center gap-0.5 text-[13px] font-semibold text-[var(--accent)]"
          >
            <span>See Events</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {!ctx ? (
          <Link
            href="/login?next=/events"
            className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 text-sm"
          >
            <span className="text-[var(--text-secondary)]">
              Sign in to view verified hackathons, fests &amp; workshops.
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          </Link>
        ) : previewEvents.length === 0 ? (
          <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 text-sm text-[var(--text-secondary)]">
            No upcoming events published right now.
          </div>
        ) : (
          <div className="space-y-2.5">
            {previewEvents.map((ev) => (
              <Link
                key={ev.id}
                href="/events"
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4"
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

      {/* 7. SHREE AI Shortcut */}
      <section aria-label="SHREE AI Shortcut">
        <Link
          href="/ai-assistant"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 shadow-xs transition-colors active:scale-[0.99]"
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
                Notes, concepts &amp; code help in Hinglish
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
