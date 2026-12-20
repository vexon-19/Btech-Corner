import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  Calendar,
  ExternalLink,
  Eye,
  GraduationCap,
  Heart,
  MapPin,
  MessageSquare,
  Rocket,
  Users,
} from 'lucide-react';
import { getCollegePageDetail } from '@/lib/colleges';
import { UserAvatar } from '@/components/ui/UserAvatar';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const college = await getCollegePageDetail(id);
  if (!college) return { title: 'College Not Found' };
  return {
    title: `${college.name} — BTech Corner Campus Hub`,
    description: `${college.name} (${college.city}, ${college.state}) student community, departments, projects, and events.`,
  };
}

export default async function CollegeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const college = await getCollegePageDetail(id);
  if (!college) notFound();

  return (
    <section className="relative min-h-[82vh] overflow-hidden border-b border-[var(--glass-stroke)] py-10 lg:py-14">
      <div className="mx-auto max-w-[1280px] space-y-8 px-5 sm:px-8 lg:px-10">
        <Link
          href="/colleges"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Colleges Directory
        </Link>

        {/* Hero Card */}
        <div className="liquid-card p-6 sm:p-9">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)]">
                {college.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={college.logoUrl}
                    alt={college.shortName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Building2 className="h-8 w-8 text-[var(--accent)]" />
                )}
              </div>
              <div>
                <span className="font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--accent)]">
                  {college.collegeType} · {college.code}
                </span>
                <h1 className="mt-1 font-serif text-3xl font-medium text-[var(--text-primary)] sm:text-4xl">
                  {college.name}
                </h1>
                <p className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[var(--accent)]" />
                    {college.city}, {college.state}, {college.country}
                  </span>
                  {college.websiteUrl && (
                    <a
                      href={college.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
                    >
                      Official Website <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-center">
              <div>
                <p className="text-xl font-semibold text-[var(--text-primary)]">
                  {college.studentCount}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">Students</p>
              </div>
              <div>
                <p className="text-xl font-semibold text-[var(--text-primary)]">
                  {college.projectCount}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">Projects</p>
              </div>
              <div>
                <p className="text-xl font-semibold text-[var(--text-primary)]">
                  {college.postCount}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">Posts</p>
              </div>
            </div>
          </div>

          {college.description && (
            <p className="mt-5 max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]">
              {college.description}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left Column: Departments + Official Reps + Events */}
          <div className="space-y-6 lg:col-span-1">
            <div className="liquid-card p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <GraduationCap className="h-4 w-4 text-[var(--accent)]" />
                Departments ({college.departments.length})
              </h2>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {college.departments.length > 0 ? (
                  college.departments.map((d) => (
                    <span
                      key={d.id}
                      className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1 text-xs text-[var(--text-primary)]"
                    >
                      {d.shortName || d.name}
                    </span>
                  ))
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">No departments seeded yet.</p>
                )}
              </div>
            </div>

            <div className="liquid-card p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <BadgeCheck className="h-4 w-4 text-emerald-500" />
                Verified Campus Representatives
              </h2>
              <div className="mt-3 space-y-2.5">
                {college.representatives.length > 0 ? (
                  college.representatives.map((rep) => (
                    <Link
                      key={rep.userId}
                      href={rep.username ? `/@${rep.username}` : `/u/${rep.userId}`}
                      className="flex items-center gap-3 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-2.5 hover:border-[var(--accent-border)]"
                    >
                      <UserAvatar name={rep.fullName} avatarUrl={rep.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {rep.fullName}
                        </p>
                        <p className="truncate text-[10px] text-[var(--accent)]">{rep.title}</p>
                      </div>
                    </Link>
                  ))
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    No official verified representatives assigned yet. Unverified users cannot
                    claim official college representation.
                  </p>
                )}
              </div>
            </div>

            <div className="liquid-card p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Calendar className="h-4 w-4 text-[var(--accent)]" />
                Campus Events
              </h2>
              <div className="mt-3 space-y-2.5">
                {college.events.length > 0 ? (
                  college.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-xs"
                    >
                      <p className="font-mono text-[10px] uppercase text-[var(--accent)]">
                        {ev.eventType} · {ev.startDate}
                      </p>
                      <p className="mt-0.5 font-semibold text-[var(--text-primary)]">{ev.title}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">No upcoming campus events yet.</p>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Popular Projects + College Feed */}
          <div className="space-y-6 lg:col-span-2">
            <div className="liquid-card p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <Rocket className="h-4 w-4 text-[var(--accent)]" />
                  Popular Student Projects
                </h2>
                <Link href="/teams" className="text-xs font-semibold text-[var(--accent)] hover:underline">
                  Explore Teams
                </Link>
              </div>
              {college.popularProjects.length > 0 ? (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {college.popularProjects.map((p) => (
                    <Link
                      key={p.id}
                      href={`/teams/projects/${encodeURIComponent(p.id)}`}
                      className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 transition hover:border-[var(--accent-border)]"
                    >
                      <p className="text-sm font-semibold text-[var(--text-primary)]">{p.title}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{p.category}</p>
                      <div className="mt-3 flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="h-3 w-3" /> {p.likesCount}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3 w-3" /> {p.viewsCount}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-[var(--text-muted)]">
                  No student projects showcased for this campus yet.
                </p>
              )}
            </div>

            <div className="liquid-card p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <MessageSquare className="h-4 w-4 text-[var(--accent)]" />
                  Recent College Feed Posts
                </h2>
                <Link
                  href="/community"
                  className="text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  Open Community
                </Link>
              </div>
              {college.posts.length > 0 ? (
                <div className="mt-3 space-y-3">
                  {college.posts.map((post) => (
                    <Link
                      key={post.id}
                      href={`/community/${encodeURIComponent(post.id)}`}
                      className="block rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 hover:border-[var(--accent-border)]"
                    >
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase text-[var(--accent)]">
                        <span>{post.postCategory}</span>
                        <span>·</span>
                        <span>{post.authorName}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                        {post.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {post.body}
                      </p>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="mt-3 rounded-xl border border-dashed border-[var(--glass-stroke)] p-6 text-center text-xs text-[var(--text-secondary)]">
                  <Users className="mx-auto mb-2 h-5 w-5 text-[var(--accent)]" />
                  No campus posts yet. Sign in from {college.shortName} to post on this college feed!
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
