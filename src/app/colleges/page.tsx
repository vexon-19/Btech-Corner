import type { Metadata } from 'next';
import { Building2 } from 'lucide-react';
import { getCollegesDirectory } from '@/lib/colleges';
import { CollegesDirectoryClient } from '@/features/colleges/CollegesDirectoryClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Indian Engineering Colleges Directory',
  description:
    'Discover engineering colleges across all Indian states and union territories with dedicated student communities, projects, and events.',
};

export default async function CollegesPage() {
  const data = await getCollegesDirectory();

  return (
    <section className="relative min-h-[82vh] overflow-hidden border-b border-[var(--glass-stroke)] py-6 sm:py-12 lg:py-16">
      <div className="mx-auto max-w-[1380px] space-y-5 px-4 sm:space-y-8 sm:px-8 lg:px-12">
        <div className="border-b border-[var(--glass-stroke)] pb-4 sm:pb-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-medium tracking-[0.1em] uppercase text-[var(--accent)] sm:px-3.5 sm:text-[11px] sm:tracking-[0.16em]">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Campus Directory</span>
          </span>
          <h1 className="mt-2.5 font-serif text-[26px] leading-tight font-medium tracking-tight text-[var(--text-primary)] sm:mt-4 sm:text-5xl">
            Engineering Colleges Across India
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:mt-2.5">
            Explore participating engineering campuses across India or request to add yours.
          </p>
        </div>

        <CollegesDirectoryClient
          initialColleges={data.colleges}
          states={data.states}
          citiesByState={data.citiesByState}
          source={data.source}
        />
      </div>
    </section>
  );
}
