import type { Metadata } from 'next';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { BugReportForm } from '@/components/support/BugReportForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Report a Bug',
  description:
    'Report technical issues, UI bugs, broken filters, upload errors, or security concerns directly to the BTech Corner administration team.',
};

export default async function ReportBugPage() {
  const ctx = await getAuthenticatedContext();

  return (
    <section className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-14 lg:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/4 h-80 w-80 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-75" />
        <div className="absolute bottom-0 right-1/4 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-70" />
      </div>

      <div className="relative mx-auto max-w-3xl px-5 sm:px-8">
        <div className="liquid-panel-strong p-6 sm:p-9">
          <BugReportForm
            mode="page"
            initialUser={
              ctx
                ? {
                    name: ctx.profile.fullName,
                    email: ctx.email,
                  }
                : null
            }
          />
        </div>
      </div>
    </section>
  );
}
