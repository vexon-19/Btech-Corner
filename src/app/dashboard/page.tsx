import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Bell,
  Bookmark,
  BookOpen,
  Clock,
  Lock,
  Megaphone,
  MessageSquare,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { getActiveRepAssignment } from '@/lib/college-reps';
import { getAuthenticatedContext, getStudentDashboardData } from '@/lib/supabase/session';
import { VerifiedRepBadge } from '@/components/ui/VerifiedRepBadge';
import {
  AnimatedCounter,
  PopBadge,
  PopIn,
  StaggerContainer,
  StaggerItem,
} from '@/components/ui/MotionPrimitives';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Student Dashboard',
  description: 'Branch-scoped academic dashboard for BTech Corner students.',
};

export default async function StudentDashboardPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return null;

  const [data, repAssignment] = await Promise.all([
    getStudentDashboardData(ctx),
    getActiveRepAssignment(ctx),
  ]);
  const firstName = ctx.profile.fullName.split(' ')[0] || ctx.profile.fullName;

  return (
    <div className="space-y-6">
      {/* Welcome & Profile Summary Banner */}
      <PopIn immediate scale={0.97}>
        <section className="liquid-card p-4 sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-[var(--glass-stroke)] pb-4 sm:gap-6 sm:pb-6 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-xs tracking-[0.12em] uppercase text-[var(--accent)] sm:text-[11px] sm:tracking-[0.18em]">
                {ctx.branch.shortName} Workspace
              </p>
              <h1 className="mt-1.5 font-serif text-[26px] leading-tight font-medium tracking-tight text-[var(--text-primary)] sm:mt-2 sm:text-4xl">
                Welcome back, {firstName}.
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)] sm:mt-2">
                Scoped to{' '}
                <span className="font-medium text-[var(--text-primary)]">{ctx.college.shortName}</span>,{' '}
                <span className="font-medium text-[var(--text-primary)]">{ctx.branch.shortName}</span> (
                {ctx.semester.label}).
              </p>
            </div>

            <div className="flex flex-wrap gap-2 sm:gap-2.5">
              {repAssignment && (
                <Link
                  href="/rep"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-blue-500/40 bg-blue-500/12 px-4 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-500/18 dark:text-sky-300"
                >
                  <VerifiedRepBadge size="xs" />
                  <span>Rep Dashboard</span>
                </Link>
              )}
              <Link
                href="/dashboard/upload"
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-4 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-8px_var(--accent-glow)] active:scale-[0.965] sm:flex-none sm:px-5"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload</span>
              </Link>
              <Link
                href="/ai-assistant"
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-semibold tracking-wider uppercase text-[var(--text-primary)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)] hover:text-[var(--accent)] active:scale-[0.965] sm:flex-none"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                <span>SHREE AI</span>
              </Link>
            </div>
          </div>

          {/* Profile & Contribution Telemetry Strip */}
          <StaggerContainer
            immediate
            staggerDelay={0.05}
            className="mt-4 grid grid-cols-2 gap-3 sm:mt-6 sm:gap-4 lg:grid-cols-4"
          >
            <StaggerItem>
              <div className="h-full rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-border)]">
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-muted)]">
                  Academic Scope
                </span>
                <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  {ctx.branch.shortName} · {ctx.semester.label}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                  <Lock className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                  <span>Locked to verified profile</span>
                </p>
              </div>
            </StaggerItem>

            <StaggerItem>
              <div className="h-full rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-border)]">
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-muted)]">
                  Approved Uploads
                </span>
                <p className="mt-1.5 font-serif text-2xl font-medium tabular-nums text-[var(--text-primary)]">
                  <AnimatedCounter value={data.contributions.approvedCount} />
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {data.contributions.pendingCount} pending moderation
                </p>
              </div>
            </StaggerItem>

            <StaggerItem>
              <div className="h-full rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-border)]">
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-muted)]">
                  Helpful Votes
                </span>
                <p className="mt-1.5 font-serif text-2xl font-medium tabular-nums text-[var(--text-primary)]">
                  <AnimatedCounter value={data.contributions.helpfulVotes} />
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  From approved contributions
                </p>
              </div>
            </StaggerItem>

            <StaggerItem>
              <div className="h-full rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-border)]">
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-muted)]">
                  Branch Peers
                </span>
                <p className="mt-1.5 font-serif text-2xl font-medium tabular-nums text-[var(--text-primary)]">
                  <AnimatedCounter value={data.branchPeers.length} />
                </p>
                <Link
                  href="/dashboard/peers"
                  className="mt-0.5 inline-block text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  View classmates →
                </Link>
              </div>
            </StaggerItem>
          </StaggerContainer>
        </section>
      </PopIn>

      {/* Main Content Two-Column Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 Columns: Branch Resources, Bookmarks, Recent, Discussions */}
        <div className="space-y-6 lg:col-span-8">
          {/* Latest Branch Resources */}
          <section className="liquid-card p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--glass-stroke)] pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Latest Resources in {ctx.branch.shortName}
                </h2>
              </div>
              <Link
                href="/resources"
                className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)] hover:underline"
              >
                Library
              </Link>
            </div>

            {data.latestResources.length > 0 ? (
              <ul className="divide-y divide-[var(--glass-stroke)]">
                {data.latestResources.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-4 py-3.5">
                    <div>
                      <p className="text-sm font-medium text-[var(--text-primary)]">{item.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {item.categoryName} · {item.subjectName} · {item.semesterLabel}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      {item.downloadCount} dl
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5 text-xs leading-relaxed text-[var(--text-secondary)]">
                No approved study resources have been published for {ctx.branch.name} yet. Verified
                notes, PYQs, and practical manuals submitted via Phase 3 upload will appear here.
              </div>
            )}
          </section>

          {/* Recently Viewed & Saved Bookmarks */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <section className="liquid-card p-6">
              <div className="mb-4 flex items-center gap-2 border-b border-[var(--glass-stroke)] pb-3">
                <Clock className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Recently Viewed
                </h2>
              </div>
              {data.recentlyViewed.length > 0 ? (
                <ul className="space-y-3">
                  {data.recentlyViewed.map((item) => (
                    <li key={item.id} className="text-xs">
                      <p className="font-medium text-[var(--text-primary)]">{item.title}</p>
                      <p className="text-[var(--text-secondary)]">{item.subjectName}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Resources you open from the library will be tracked here automatically.
                </p>
              )}
            </section>

            <section className="liquid-card p-6">
              <div className="mb-4 flex items-center gap-2 border-b border-[var(--glass-stroke)] pb-3">
                <Bookmark className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Saved Bookmarks
                </h2>
              </div>
              {data.bookmarks.length > 0 ? (
                <ul className="space-y-3">
                  {data.bookmarks.map((item) => (
                    <li key={item.id} className="text-xs">
                      <p className="font-medium text-[var(--text-primary)]">{item.title}</p>
                      <p className="text-[var(--text-secondary)]">{item.categoryName}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Bookmark important exam PDFs and lab guides to keep them pinned for quick
                  revision.
                </p>
              )}
            </section>
          </div>

          {/* Branch Discussions */}
          <section className="liquid-card p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--glass-stroke)] pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {ctx.branch.shortName} Community Discussions
                </h2>
              </div>
              <Link
                href="/community"
                className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)] hover:underline"
              >
                Community
              </Link>
            </div>

            {data.discussions.length > 0 ? (
              <ul className="divide-y divide-[var(--glass-stroke)]">
                {data.discussions.map((thread) => (
                  <li key={thread.id} className="py-3">
                    <Link
                      href={`/community/${thread.id}`}
                      className="block text-sm font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--accent)]"
                    >
                      {thread.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {thread.replyCount} replies ·{' '}
                      {thread.isCrossBranch ? 'Cross-branch' : ctx.branch.shortName}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-5 text-xs leading-relaxed text-[var(--text-secondary)]">
                No branch discussions posted yet. Start a subject question, study circle, or
                resource request in your branch community.{' '}
                <Link href="/community" className="font-semibold text-[var(--accent)] hover:underline">
                  Open Community Hub →
                </Link>
              </div>
            )}
          </section>
        </div>

        {/* Right 4 Columns: Announcements, Notifications, Privacy Summary */}
        <div className="space-y-6 lg:col-span-4">
          {/* Announcements */}
          <section className="liquid-card p-6">
            <div className="mb-4 flex items-center gap-2 border-b border-[var(--glass-stroke)] pb-3">
              <Megaphone className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Branch Announcements
              </h2>
            </div>

            {data.announcements.length > 0 ? (
              <ul className="space-y-4">
                {data.announcements.map((ann) => (
                  <li key={ann.id} className="border-l-2 border-[var(--accent)] pl-3">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{ann.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {ann.body}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                No active announcements for {ctx.branch.name} or {ctx.college.shortName} right now.
              </p>
            )}
          </section>

          {/* Notifications */}
          <section className="liquid-card p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--glass-stroke)] pb-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Notifications</h2>
              </div>
              <PopBadge className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--accent)]">
                {data.notifications.filter((n) => !n.isRead).length} unread
              </PopBadge>
            </div>

            {data.notifications.length > 0 ? (
              <ul className="space-y-3">
                {data.notifications.map((note) => (
                  <li key={note.id} className="border-b border-[var(--glass-stroke)] pb-2.5 last:border-b-0">
                    <p className="text-xs font-medium text-[var(--text-primary)]">{note.title}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{note.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Upload approval alerts and discussion replies will appear here.
              </p>
            )}
          </section>

          {/* Same-Branch Classmates Quick Card */}
          <section className="liquid-card p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--glass-stroke)] pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Classmates ({ctx.branch.shortName})
                </h2>
              </div>
              <Link
                href="/dashboard/peers"
                className="font-mono text-[11px] uppercase text-[var(--accent)] hover:underline"
              >
                All
              </Link>
            </div>

            {data.branchPeers.length > 0 ? (
              <ul className="space-y-3">
                {data.branchPeers.slice(0, 4).map((peer) => (
                  <li key={peer.id} className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] font-mono text-[11px] font-semibold text-[var(--accent)]">
                      {peer.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                        {peer.fullName}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {[peer.branchLabel, peer.semesterLabel].filter(Boolean).join(' · ') ||
                          'Verified Branch Member'}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                You are among the first verified students in {ctx.branch.name}. As classmates verify
                their accounts, they will appear here.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
