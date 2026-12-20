import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Lock, MessageSquare, Users } from 'lucide-react';
import { getAuthenticatedContext, getStudentDashboardData } from '@/lib/supabase/session';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';
import { UserAvatar } from '@/components/ui/UserAvatar';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Branch Peers',
  description: 'Discover verified classmates within your engineering branch.',
};

export default async function DashboardPeersPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return null;

  const data = await getStudentDashboardData(ctx);

  return (
    <div className="space-y-6">
      <div className="liquid-card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--glass-stroke)] pb-5">
          <div>
            <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent)]">
              Branch Cohort Directory
            </p>
            <h1 className="mt-2 font-serif text-3xl font-medium text-[var(--text-primary)]">
              {ctx.branch.name} Peers
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
              <Lock className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>Private IDs & contacts hidden</span>
            </span>
            <LiquidLinkButton href="/community" variant="secondary" size="sm" className="rounded-full">
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Branch Discussions</span>
            </LiquidLinkButton>
          </div>
        </div>

        <p className="mt-4 text-sm text-[var(--text-secondary)]">
          Showing verified students from {ctx.college.shortName} enrolled in {ctx.branch.name}.
          Only profile fields explicitly permitted by each student are displayed.
        </p>
      </div>

      {data.branchPeers.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.branchPeers.map((peer) => (
            <article
              key={peer.id}
              className="liquid-card liquid-card-hover flex flex-col justify-between p-6"
            >
              <div className="flex items-start gap-4">
                <UserAvatar name={peer.fullName} avatarUrl={peer.avatarUrl} size="lg" />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/contributors/${peer.id}`}
                    className="font-serif text-xl font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--accent)]"
                  >
                    {peer.fullName}
                  </Link>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {[peer.collegeLabel, peer.branchLabel, peer.semesterLabel]
                      .filter(Boolean)
                      .join(' · ') || 'Verified Student'}
                  </p>
                  {peer.bio && (
                    <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {peer.bio}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 border-t border-[var(--glass-stroke)] pt-3">
                <Link
                  href={`/contributors/${peer.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  <span>View Contributor Profile</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : data.peersStatus === 'unavailable' ? (
        <div className="liquid-card p-10 text-center">
          <Users className="mx-auto h-7 w-7 text-amber-500" aria-hidden="true" />
          <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
            Peer directory temporarily unavailable
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
            {data.peersError ||
              'We could not reach the branch peer directory right now. Please refresh in a moment.'}
          </p>
        </div>
      ) : (
        <div className="liquid-card p-10 text-center">
          <Users className="mx-auto h-7 w-7 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
            No other peers in {ctx.branch.shortName} yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
            As more verified {ctx.branch.name} classmates from {ctx.college.shortName} complete
            email verification, they will appear in this branch-scoped directory.
          </p>
        </div>
      )}
    </div>
  );
}
