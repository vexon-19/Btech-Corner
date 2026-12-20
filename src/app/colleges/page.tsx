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
    <section className="relative min-h-[82vh] overflow-hidden border-b border-[var(--glass-stroke)] py-12 lg:py-16">
      <div className="mx-auto max-w-[1380px] space-y-8 px-5 sm:px-8 lg:px-12">
        <div className="border-b border-[var(--glass-stroke)] pb-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Campus Directory</span>
          </span>
          <h1 className="mt-4 font-serif text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl">
            Engineering Colleges Across India
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Explore participating IITs, NITs, IIITs, state universities, autonomous institutes, and
            private engineering campuses—or request to add your college if it isn’t listed yet.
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
