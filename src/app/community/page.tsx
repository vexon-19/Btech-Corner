import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { MessageSquare } from 'lucide-react';
import { ContextualGuestAccess } from '@/components/auth/ContextualGuestAccess';
import { getAcademicCatalog } from '@/lib/academics';
import { getCommunityFeed } from '@/lib/community';
import { getSocialCommunityFeed } from '@/lib/social-feed';
import { getAuthSessionState, getStudentDashboardData } from '@/lib/supabase/session';
import { AllIndiaCommunityFeed } from '@/features/community/AllIndiaCommunityFeed';
import { CommunityHubView } from '@/features/community/CommunityHubView';
import { FadeUp, RevealText } from '@/components/ui/MotionPrimitives';
import { PreferencesStatusBanner } from '@/components/ui/PreferencesStatusBanner';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Community — My College & India Feeds',
  description:
    'Connect with engineering peers from your college and across India: projects, achievements, discussions, and events.',
};

export default async function CommunityPage() {
  const sessionState = await getAuthSessionState();

  if (sessionState.status === 'ready') {
    const ctx = sessionState.context;
    const [socialFeed, threads, catalog, dashData] = await Promise.all([
      getSocialCommunityFeed({
        viewerUserId: ctx.userId,
        viewerCollegeId: ctx.college.id,
        feedScope: 'college',
        limit: 20,
      }).catch(() => ({
        posts: [],
        schemaLegacy: false,
        capabilityStatus: 'unavailable' as const,
        missingItems: [] as string[],
        diagnosticMessage:
          'Unable to reach the Community feed right now. Please retry in a moment.',
      })),
      getCommunityFeed(ctx, { scope: 'all', limit: 40 }).catch(() => []),
      getAcademicCatalog(),
      getStudentDashboardData(ctx).catch((err: unknown) => {
        console.error(
          `[BTech Corner CommunityPage] getStudentDashboardData failed: ${err instanceof Error ? err.message : 'Unexpected error'}`,
        );
        return null;
      }),
    ]);

    return (
      <section className="relative min-h-[78vh] overflow-hidden border-b border-[var(--glass-stroke)] py-12 lg:py-16">
        <div className="mx-auto max-w-[1380px] space-y-10 px-5 sm:px-8 lg:px-12">
          <FadeUp immediate className="border-b border-[var(--glass-stroke)] pb-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>All-India Student Community</span>
            </span>
            <RevealText
              as="h1"
              immediate
              className="mt-4 font-serif text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl"
            >
              My College &amp; India Engineering Feeds
            </RevealText>
            <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
              Start on <strong>My College Feed</strong> ({ctx.college.shortName}) or switch to the
              nationwide <strong>India Feed</strong> to discover projects, achievements, hackathons,
              and discussions from campuses across India.
            </p>
          </FadeUp>

          {ctx.preferencesStatus === 'unavailable' && <PreferencesStatusBanner />}

          <AllIndiaCommunityFeed
            initialScope="college"
            initialPosts={socialFeed.posts}
            schemaLegacy={socialFeed.schemaLegacy}
            capabilityStatus={socialFeed.capabilityStatus}
            missingItems={socialFeed.missingItems}
            diagnosticMessage={socialFeed.diagnosticMessage}
            viewer={{
              userId: ctx.userId,
              fullName: ctx.profile.fullName,
              collegeName: ctx.college.name,
              collegeShortName: ctx.college.shortName,
              branchName: ctx.branch.name,
            }}
          />

          <div className="border-t border-[var(--glass-stroke)] pt-10">
            <h2 className="mb-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
              Branch Q&amp;A Threads &amp; Peer Discovery
            </h2>
            <CommunityHubView
              studentContext={{
                userId: ctx.userId,
                collegeName: ctx.college.name,
                collegeShortName: ctx.college.shortName,
                branchId: ctx.branch.id,
                branchName: ctx.branch.name,
                branchShortName: ctx.branch.shortName,
                semesterId: ctx.semester.id,
                semesterLabel: ctx.semester.label,
              }}
              initialThreads={threads}
              semesters={catalog.semesters}
              branchPeers={dashData?.branchPeers ?? []}
              peersStatus={dashData?.peersStatus ?? (dashData ? 'loaded' : 'unavailable')}
              peersError={dashData?.peersError ?? null}
            />
          </div>
        </div>
      </section>
    );
  }

  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding?next=%2Fcommunity');
  }

  return <ContextualGuestAccess variant="community" nextPath="/community" />;
}
