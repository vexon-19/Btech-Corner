import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { ContextualGuestAccess } from '@/components/auth/ContextualGuestAccess';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { getProfileWorkspaceData } from '@/lib/profile';
import { getAuthSessionState } from '@/lib/supabase/session';
import { DashboardThemeSync } from '@/components/dashboard/DashboardThemeSync';
import { MyProfileWorkspace } from '@/features/profile/MyProfileWorkspace';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'My Profile',
  description:
    'Manage your BTech Corner student profile, photo, contributions, activity, bookmarks, and academic visibility.',
};

export default async function MyProfilePage() {
  const sessionState = await getAuthSessionState();

  if (sessionState.status === 'unauthenticated') {
    return <ContextualGuestAccess variant="profile" nextPath="/profile" />;
  }

  if (sessionState.status === 'profile_unavailable') {
    return <ProfileUnavailableNotice retryHref="/profile" />;
  }

  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding?next=%2Fprofile');
  }

  const context = sessionState.context;

  if (context.profile.isSuspended) {
    return (
      <section className="flex min-h-[70vh] items-center justify-center border-b border-[var(--glass-stroke)] px-5 py-20">
        <div className="liquid-card max-w-md p-8 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-red-500" aria-hidden="true" />
          <h1 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
            Account Suspended
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Your BTech Corner account has been suspended by an administrator. Contact campus
            moderation for review.
          </p>
          <div className="mt-6">
            <Link
              href="/contact"
              className="inline-flex h-10 items-center rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-6 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)]"
            >
              Contact Support
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (!context.profile.emailVerified) {
    redirect('/login');
  }

  const workspaceData = await getProfileWorkspaceData(context);

  return (
    <>
      <DashboardThemeSync preferences={context.preferences} />
      <MyProfileWorkspace context={context} initialData={workspaceData} />
    </>
  );
}
