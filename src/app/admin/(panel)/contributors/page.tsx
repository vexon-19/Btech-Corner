import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Award, BookOpenCheck, Download, MessageSquare, ThumbsUp } from 'lucide-react';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminAnalyticsData } from '@/lib/admin-data';
import { UserAvatar } from '@/components/ui/UserAvatar';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Contributors',
  description: 'Verified contributor output, downloads, helpful votes, and community engagement.',
};

export default async function AdminContributorsPage() {
  await requireAdminPageContext();
  const analytics = await getAdminAnalyticsData('all');

  return (
    <div className="space-y-6">
      <div className="liquid-card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:p-8">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent)]">
            Contributor Management
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-medium text-[var(--text-primary)]">
            Verified Student Contributions
          </h1>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
            Live breakdown of uploads, approved materials, downloads, helpful peer votes, and
            community threads using authentic PostgreSQL totals.
          </p>
        </div>

        <Link
          href="/contributors"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)]"
        >
          <span>Public Leaderboard</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="liquid-card overflow-hidden">
        {analytics.contributors.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  <th className="px-5 py-3">Rank</th>
                  <th className="px-4 py-3">Contributor</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3 text-right">Total Uploads</th>
                  <th className="px-4 py-3 text-right">Approved</th>
                  <th className="px-4 py-3 text-right">Downloads</th>
                  <th className="px-4 py-3 text-right">Helpful Votes</th>
                  <th className="px-4 py-3 text-right">Community</th>
                  <th className="px-5 py-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-stroke)]">
                {analytics.contributors.map((c, idx) => (
                  <tr key={c.userId} className="hover:bg-[var(--glass-surface-subtle)]">
                    <td className="px-5 py-3.5 font-mono font-semibold text-[var(--text-muted)]">
                      #{idx + 1}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar name={c.fullName} avatarUrl={c.avatarUrl} size="sm" />
                        <span className="font-semibold text-[var(--text-primary)]">{c.fullName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--text-secondary)]">{c.branchName}</td>
                    <td className="px-4 py-3.5 text-right font-mono text-[var(--text-secondary)]">
                      {c.totalUploads}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-[var(--text-primary)]">
                      <span className="inline-flex items-center gap-1">
                        <BookOpenCheck className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                        {c.approvedUploads}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Download className="h-3 w-3" aria-hidden="true" />
                        {c.downloads}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                        {c.helpfulVotes}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" aria-hidden="true" />
                        {c.communityPosts}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={`/contributors/${c.userId}`}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
                      >
                        <span>View</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-10 text-center">
            <Award className="mx-auto h-7 w-7 text-[var(--accent)]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
              No verified contributors recorded yet
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Real contribution totals will populate automatically once students upload resources or
              start branch discussions.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
