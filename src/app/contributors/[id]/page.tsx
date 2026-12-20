import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpenCheck,
  Calendar,
  Download,
  Eye,
  Lock,
  ThumbsUp,
} from 'lucide-react';
import { CONTRIBUTOR_BADGES } from '@/data/categories';
import { BADGE_BY_SLUG, getPublicContributorById } from '@/lib/contributors';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { ContributorBadgePill } from '@/components/contributors/ContributorBadgePill';
import { StudyHubAuthGate } from '@/features/resources/StudyHubAuthGate';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';
import { PopIn, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { IdentityBadge } from '@/components/ui/IdentityBadge';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const data = await getPublicContributorById(id);
  if (!data) {
    return { title: 'Contributor Not Found' };
  }
  return {
    title: `${data.profile.fullName} — Contributor Profile`,
    description: `Verified academic contributions and earned badges for ${data.profile.fullName} on BTech Corner.`,
  };
}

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

export default async function ContributorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  const detail = await getPublicContributorById(id, ctx);
  if (!detail) {
    notFound();
  }

  const { profile, resources } = detail;

  return (
    <section className="relative min-h-[78vh] overflow-hidden border-b border-[var(--glass-stroke)] py-12 lg:py-16">
      <div className="mx-auto max-w-[1380px] space-y-8 px-5 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/contributors"
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--accent)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Leaderboard</span>
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
            <Lock className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
            <span>Public profile scoped by student privacy settings</span>
          </span>
        </div>

        {/* Hero Contributor Card */}
        <PopIn immediate scale={0.97}>
          <div className="liquid-card p-6 sm:p-8 lg:p-10">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <UserAvatar
                  name={profile.fullName}
                  avatarUrl={profile.avatarUrl}
                  size="hero"
                  className="shadow-[var(--glass-shadow)]"
                />
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--accent)]">
                    Verified Contributor
                  </span>
                  <h1 className="mt-2.5 flex flex-wrap items-center gap-2 font-serif text-3xl font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl">
                    <span>{profile.fullName}</span>
                    <IdentityBadge
                      isSuperAdmin={profile.isVerifiedSuperAdmin}
                      isCollegeRep={profile.isVerifiedCollegeRep}
                      size="md"
                      showLabel
                    />
                  </h1>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                    {[profile.collegeName, profile.branchName, profile.semesterLabel]
                      .filter(Boolean)
                      .join(' · ') || 'Verified Student Member'}
                  </p>
                  {profile.bio && (
                    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
                      {profile.bio}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-[11px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      Member since {formatDate(profile.joinedAt)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <LiquidLinkButton href="/resources" variant="secondary" size="md" className="rounded-full">
                  <span>Browse Library</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </LiquidLinkButton>
              </div>
            </div>

            {profile.badgeSlugs.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2 border-t border-[var(--glass-stroke)] pt-5">
                {profile.badgeSlugs.map((slug) => (
                  <ContributorBadgePill key={slug} slug={slug} />
                ))}
              </div>
            )}

            {/* Metrics */}
            <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[var(--glass-stroke)] pt-6 sm:grid-cols-4">
              <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-muted)]">
                  Approved Uploads
                </span>
                <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-[var(--text-primary)]">
                  {profile.approvedCount}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-muted)]">
                  Helpful Votes
                </span>
                <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-[var(--text-primary)]">
                  {profile.helpfulVotes}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-muted)]">
                  Total Downloads
                </span>
                <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-[var(--text-primary)]">
                  {profile.totalDownloads}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-muted)]">
                  Badges Earned
                </span>
                <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-[var(--text-primary)]">
                  {profile.badgeSlugs.length}
                </p>
              </div>
            </div>
          </div>
        </PopIn>

        {/* Badges Progress Grid */}
        <div className="liquid-card p-6 sm:p-8">
          <div className="mb-5 flex items-center gap-2 border-b border-[var(--glass-stroke)] pb-3">
            <Award className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
              Recognition Badges
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Object.values(BADGE_BY_SLUG).map((badgeDef) => {
              const earned = profile.badgeSlugs.includes(badgeDef.slug);
              const meta = CONTRIBUTOR_BADGES.find((b) => b.name === badgeDef.name);
              return (
                <div
                  key={badgeDef.slug}
                  className={
                    earned
                      ? 'rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4'
                      : 'rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 opacity-60'
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      {earned ? 'Earned' : 'Locked'}
                    </span>
                    <Award
                      className={`h-4 w-4 ${earned ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`}
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="mt-2 font-serif text-lg font-medium text-[var(--text-primary)]">
                    {badgeDef.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {meta?.criterion ?? badgeDef.criterion}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Public Contribution History (Strictly Approved Resources) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                {ctx ? `Contribution History (${resources.length})` : 'Contribution History'}
              </h2>
            </div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              {ctx ? 'Approved submissions only' : 'Sign in required'}
            </span>
          </div>

          {!ctx ? (
            <StudyHubAuthGate
              compact
              nextPath={`/contributors/${encodeURIComponent(id)}`}
              description={`Sign in to explore approved notes, previous-year papers, and study resources shared by ${profile.fullName} and students across India.`}
            />
          ) : resources.length > 0 ? (
            <StaggerContainer className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {resources.map((item) => (
                <StaggerItem key={item.id}>
                  <article className="liquid-card liquid-card-hover flex h-full flex-col justify-between p-6">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                          {item.categoryName}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                          {item.semesterLabel} · {item.subjectName}
                        </span>
                      </div>

                      <Link
                        href={`/resources/${item.id}`}
                        className="mt-4 block font-serif text-xl font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--accent)]"
                      >
                        {item.title}
                      </Link>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-5 space-y-3 border-t border-[var(--glass-stroke)] pt-4">
                      <div className="flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
                        <span>{formatDate(item.createdAt)}</span>
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <Download className="h-3 w-3" aria-hidden="true" />
                            {item.downloadCount}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                            {item.helpfulCount}
                          </span>
                        </div>
                      </div>

                      <LiquidLinkButton
                        href={`/resources/${item.id}`}
                        variant="secondary"
                        size="sm"
                        className="w-full rounded-full"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View Resource</span>
                      </LiquidLinkButton>
                    </div>
                  </article>
                </StaggerItem>
              ))}
            </StaggerContainer>
          ) : (
            <div className="liquid-card p-8 text-center">
              <p className="text-sm text-[var(--text-secondary)]">
                No public approved uploads available from this contributor yet.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
