import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { isStaffRole } from '@/lib/admin-auth';
import { getModerationQueueData } from '@/lib/resources';
import { getAuthSessionState } from '@/lib/supabase/session';
import { ModerationQueueView } from '@/features/moderation/ModerationQueueView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Moderation Dashboard',
  description: 'Review pending academic submissions, preview files, and triage reports.',
};

export default async function ModeratorDashboardPage() {
  const sessionState = await getAuthSessionState();
  if (sessionState.status === 'unauthenticated') {
    redirect('/login?next=/moderator');
  }
  if (sessionState.status === 'profile_unavailable') {
    return <ProfileUnavailableNotice retryHref="/moderator" />;
  }
  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding');
  }
  const ctx = sessionState.context;

  if (ctx.profile.isSuspended || !ctx.profile.emailVerified) {
    redirect('/dashboard');
  }
  if (!isStaffRole(ctx.profile.role)) {
    redirect('/dashboard');
  }

  const queue = await getModerationQueueData('all');

  return (
    <section className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-12 lg:py-16">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <ModerationQueueView
          initialResources={queue.resources}
          initialReports={queue.reports}
          moderatorName={ctx.profile.fullName}
          moderatorRole={ctx.profile.role}
        />
      </div>
    </section>
  );
}
