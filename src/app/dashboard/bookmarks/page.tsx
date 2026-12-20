import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Bookmark, Clock } from 'lucide-react';
import { getAuthenticatedContext, getStudentDashboardData } from '@/lib/supabase/session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Saved Bookmarks & History',
  description: 'Quickly revisit your bookmarked study materials and recently viewed resources.',
};

export default async function DashboardBookmarksPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return null;

  const data = await getStudentDashboardData(ctx);

  return (
    <div className="space-y-6">
      <div className="liquid-card p-6 sm:p-8">
        <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent)]">
          Personal Collections
        </p>
        <h1 className="mt-2 font-serif text-3xl font-medium text-[var(--text-primary)]">
          Saved Bookmarks & Recent Activity
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="liquid-card p-6">
          <div className="mb-4 flex items-center gap-2 border-b border-[var(--glass-stroke)] pb-3">
            <Bookmark className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Saved Bookmarks</h2>
          </div>

          {data.bookmarks.length > 0 ? (
            <ul className="divide-y divide-[var(--glass-stroke)]">
              {data.bookmarks.map((item) => (
                <li key={item.id} className="py-3.5">
                  <Link
                    href={`/resources/${item.id}`}
                    className="group flex items-start justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {item.categoryName} · {item.subjectName} · {item.semesterLabel}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--accent)]" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              You haven’t bookmarked any resources yet. Open any resource in the library to save
              it here.
            </p>
          )}
        </section>

        <section className="liquid-card p-6">
          <div className="mb-4 flex items-center gap-2 border-b border-[var(--glass-stroke)] pb-3">
            <Clock className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Recently Viewed</h2>
          </div>

          {data.recentlyViewed.length > 0 ? (
            <ul className="divide-y divide-[var(--glass-stroke)]">
              {data.recentlyViewed.map((item) => (
                <li key={item.id} className="py-3.5">
                  <Link
                    href={`/resources/${item.id}`}
                    className="group flex items-start justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {item.categoryName} · {item.subjectName} · {item.semesterLabel}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--accent)]" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Resources you open will appear here automatically for quick resumption.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
