import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Calendar } from 'lucide-react';
import { ContextualGuestAccess } from '@/components/auth/ContextualGuestAccess';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { getAcademicCatalog } from '@/lib/academics';
import { getVisibleEventsForViewer } from '@/lib/events-opportunities';
import { getEventPermissions } from '@/lib/events-rbac';
import { getAuthSessionState } from '@/lib/supabase/session';
import { EventsClient } from '@/features/events/EventsClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Events — Official Campus & National Events',
  description:
    'Official engineering hackathons, coding competitions, college fests, workshops, and seminars verified by your campus and BTech Corner.',
};

export default async function EventsPage() {
  const sessionState = await getAuthSessionState();
  if (sessionState.status === 'unauthenticated') {
    return <ContextualGuestAccess variant="events" nextPath="/events" />;
  }
  if (sessionState.status === 'profile_unavailable') {
    return <ProfileUnavailableNotice retryHref="/events" />;
  }
  if (sessionState.status === 'needs_onboarding') {
    redirect('/onboarding?next=%2Fevents');
  }

  const auth = sessionState.context;
  const catalog = await getAcademicCatalog();

  const perms = await getEventPermissions(auth);
  const eventsData = await getVisibleEventsForViewer(auth, perms, {
    timeframe: 'upcoming',
  });

  // Expose college/branch selector lists only when the signed-in actor can create events
  const allowedColleges = perms.isSuperAdmin
    ? catalog.colleges.map((c) => ({ id: c.id, name: c.name, shortName: c.shortName, city: c.city, state: c.state }))
    : perms.isCollegeRep && perms.repCollegeId
      ? catalog.colleges
          .filter((c) => c.id === perms.repCollegeId)
          .map((c) => ({ id: c.id, name: c.name, shortName: c.shortName, city: c.city, state: c.state }))
      : [];

  const allowedBranches = perms.isSuperAdmin
    ? catalog.branches.map((b) => ({ id: b.id, collegeId: b.collegeId, name: b.name, shortName: b.shortName }))
    : perms.isCollegeRep && perms.repCollegeId
      ? catalog.branches
          .filter(
            (b) =>
              b.collegeId === perms.repCollegeId &&
              (perms.repBranchId === null || b.id === perms.repBranchId),
          )
          .map((b) => ({ id: b.id, collegeId: b.collegeId, name: b.name, shortName: b.shortName }))
      : [];

  return (
    <section className="relative min-h-[82vh] overflow-hidden border-b border-[var(--glass-stroke)] py-6 sm:py-12 lg:py-16">
      <div className="mx-auto max-w-[1380px] space-y-5 px-4 sm:space-y-8 sm:px-8 lg:px-12">
        <div className="border-b border-[var(--glass-stroke)] pb-4 sm:pb-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-medium tracking-[0.1em] uppercase text-[var(--accent)] sm:px-3.5 sm:text-[11px] sm:tracking-[0.16em]">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Campus &amp; National Events</span>
          </span>
          <h1 className="mt-2.5 font-serif text-[26px] leading-tight font-medium tracking-tight text-[var(--text-primary)] sm:mt-4 sm:text-5xl">
            Hackathons, Workshops &amp; Tech Fests
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:mt-2.5">
            {auth
              ? `Verified events for ${auth.college.shortName} and across India.`
              : 'Public All-India events — sign in for campus events.'}
          </p>
        </div>

        <EventsClient
          initialItems={eventsData.items}
          initialError={eventsData.error}
          states={catalog.states ?? []}
          allowedColleges={allowedColleges}
          allowedBranches={allowedBranches}
          isAuthenticated={Boolean(auth)}
          viewerCollegeName={auth?.college.shortName ?? null}
          permissions={{
            canCreate: perms.canCreate,
            isSuperAdmin: perms.isSuperAdmin,
            isCollegeRep: perms.isCollegeRep,
            repCollegeId: perms.repCollegeId,
            repBranchId: perms.repBranchId,
            repTitle: perms.repTitle,
          }}
          schemaMissing={eventsData.schemaMissing}
        />
      </div>
    </section>
  );
}
