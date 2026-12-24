import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ContextualGuestAccess } from '@/components/auth/ContextualGuestAccess';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { getAcademicCatalog } from '@/lib/academics';
import { getAuthSessionState } from '@/lib/supabase/session';
import { getTeamsHubBundle } from '@/lib/teams';
import { TeamsHubClient, type TeamsSectionTab } from '@/features/teams/TeamsHubClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Teams & Projects',
  description:
    'Create engineering teams, collaborate inside project workspaces, join via @username or invite link, and showcase student projects.',
};

export default async function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const sp = await searchParams;
  const rawSection = sp.section;
  const initialSection: TeamsSectionTab =
    rawSection === 'post' ||
    rawSection === 'create' ||
    rawSection === 'explore' ||
    rawSection === 'my-teams'
      ? rawSection
      : 'explore';

  const sessionState = await getAuthSessionState();
  const nextPath = rawSection ? `/teams?section=${encodeURIComponent(rawSection)}` : '/teams';

  if (sessionState.status === 'unauthenticated') {
    return <ContextualGuestAccess variant="teams" nextPath={nextPath} />;
  }
  if (sessionState.status === 'profile_unavailable') {
    return <ProfileUnavailableNotice retryHref={nextPath} />;
  }
  if (sessionState.status === 'needs_onboarding') {
    redirect(`/onboarding?next=${encodeURIComponent(nextPath)}`);
  }

  const authContext = sessionState.context;
  const [catalog, bundle] = await Promise.all([
    getAcademicCatalog(),
    getTeamsHubBundle(authContext),
  ]);

  return (
    <TeamsHubClient
      key={initialSection}
      initialSection={initialSection}
      initialBundle={bundle}
      authContext={authContext}
      catalog={catalog}
    />
  );
}
