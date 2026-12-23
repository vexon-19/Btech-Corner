import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Award, Lock, ShieldCheck } from 'lucide-react';
import { ContextualGuestAccess } from '@/components/auth/ContextualGuestAccess';
import { getAcademicCatalog } from '@/lib/academics';
import { getPublicContributorsLeaderboard } from '@/lib/contributors';
import { getAuthSessionState } from '@/lib/supabase/session';
import { ContributorLeaderboardView } from '@/features/contributors/ContributorLeaderboardView';
import { FadeUp, RevealText } from '@/components/ui/MotionPrimitives';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Contributors',
  description: 'Verified student contributor profiles, earned badges, and real contribution leaderboard.',
};

export default async function ContributorsPage() {
  const sessionState = await getAuthSessionState();
  if (sessionState.status === 'unauthenticated') {
    return <ContextualGuestAccess variant="rankings" nextPath="/contributors" />;
  }
  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding?next=%2Fcontributors');
  }

  const [contributors, catalog] = await Promise.all([
    getPublicContributorsLeaderboard({ sort: 'approved', limit: 60 }),
    getAcademicCatalog(),
  ]);

  return (
    <section className="relative min-h-[78vh] overflow-hidden border-b border-[var(--glass-stroke)] py-6 sm:py-14 lg:py-20">
      <div className="relative mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
        <FadeUp immediate className="mb-6 flex flex-col justify-between gap-4 border-b border-[var(--glass-stroke)] pb-5 sm:mb-10 sm:gap-6 sm:pb-8 lg:flex-row lg:items-end">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-medium tracking-[0.1em] uppercase text-[var(--accent)] sm:px-3.5 sm:text-[11px] sm:tracking-[0.16em]">
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Contributor Leaderboard</span>
            </span>
            <RevealText
              as="h1"
              immediate
              className="mt-3 font-serif text-[26px] leading-tight font-medium tracking-tight text-[var(--text-primary)] sm:mt-4 sm:text-5xl"
            >
              Verified Peer Contributors.
            </RevealText>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
              Every resource approved through moderation credits its authenticated uploader
              automatically. Only approved uploads and peer helpful votes count toward public
              standings and badges.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-2 font-mono text-[11px] text-[var(--text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>{contributors.length} Ranked Contributors</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 py-2 font-mono text-[11px] text-[var(--text-secondary)]">
              <Lock className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>Enrollment & phones private</span>
            </span>
          </div>
        </FadeUp>

        <ContributorLeaderboardView initialContributors={contributors} catalog={catalog} />
      </div>
    </section>
  );
}
