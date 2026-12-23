'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Download, Loader2, TrendingUp } from 'lucide-react';
import { AdminActivityChart, AdminHorizontalBarList } from '@/components/admin/AdminCharts';
import { cn } from '@/lib/utils';
import type { AdminAnalyticsBundle, AdminDateRange } from '@/types/admin';

const RANGE_OPTIONS: { value: AdminDateRange; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: '90d', label: '90 Days' },
  { value: 'all', label: 'All Time' },
];

export function AdminAnalyticsView({
  initialBundle,
}: {
  initialBundle: AdminAnalyticsBundle;
}) {
  const [bundle, setBundle] = useState<AdminAnalyticsBundle>(initialBundle);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const changeRange = async (range: AdminDateRange) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/admin/analytics?range=${range}`, { cache: 'no-store' });
      const json = (await res.json()) as AdminAnalyticsBundle & { error?: string };
      if (!res.ok || !json.summary) {
        setLoadError(json.error || 'Could not load analytics for the selected window.');
        return;
      }
      setBundle(json);
    } catch {
      setLoadError('Network error while loading analytics. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="liquid-card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:p-8">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent)]">
            Website Analytics
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-medium text-[var(--text-primary)]">
            Growth, Engagement &amp; Subject Impact
          </h1>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
            Accurate platform engagement derived strictly from recorded registrations, approved
            uploads, resource downloads, helpful votes, discussions, and comments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {loading && <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />}
          <div className="inline-flex flex-wrap rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={loading}
                onClick={() => changeRange(opt.value)}
                className={cn(
                  'rounded-full px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition-all',
                  bundle.range === opt.value
                    ? 'bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300"
        >
          {loadError}
        </div>
      )}

      {bundle.warnings && bundle.warnings.length > 0 && (
        <div
          role="alert"
          className="space-y-1 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200"
        >
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Partial analytics warnings:</span>
          </p>
          <ul className="list-inside list-disc space-y-0.5 pl-1 font-mono text-[11px]">
            {bundle.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <AdminActivityChart
        series={bundle.series}
        title="Registration, Upload, Download & Community Trends"
        subtitle="Switch metrics above the chart to compare verified time-series activity."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <AdminHorizontalBarList
          title="Active Branches"
          subtitle="Distinct students, uploads, and discussions per college branch UUID."
          searchable
          activeOnlyToggle
          defaultActiveOnly={bundle.branchDistribution.some(
            (b) => b.studentsCount + b.resourcesCount + b.discussionsCount > 0,
          )}
          maxScrollHeightClass="max-h-[420px]"
          items={bundle.branchDistribution.map((b) => ({
            key: b.branchId,
            label: b.branchName,
            subLabel: b.collegeShortName || b.collegeName || undefined,
            value: b.studentsCount + b.resourcesCount + b.discussionsCount,
            secondaryText: `${b.studentsCount} student${b.studentsCount === 1 ? '' : 's'} · ${b.resourcesCount} file${b.resourcesCount === 1 ? '' : 's'} · ${b.discussionsCount} thread${b.discussionsCount === 1 ? '' : 's'}`,
          }))}
        />

        <AdminHorizontalBarList
          title="Popular Engineering Subjects"
          subtitle="Approved resource coverage and total downloads per subject."
          items={bundle.popularSubjects.map((sub) => ({
            key: sub.subjectName,
            label: sub.subjectName,
            value: sub.downloadCount + sub.resourceCount * 2,
            secondaryText: `${sub.resourceCount} approved · ${sub.downloadCount} downloads`,
          }))}
          emptyLabel="No approved subject metrics in this window yet."
        />
      </div>

      {/* Most Downloaded Resources */}
      <div className="liquid-card p-6 sm:p-7">
        <div className="mb-4 flex items-center justify-between border-b border-[var(--glass-stroke)] pb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
              Most Downloaded Approved Resources
            </h2>
          </div>
          <span className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
            Top {bundle.topDownloadedResources.length}
          </span>
        </div>

        {bundle.topDownloadedResources.length > 0 ? (
          <>
            {/* Mobile Card List */}
            <div className="space-y-2.5 md:hidden">
              {bundle.topDownloadedResources.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3.5"
                >
                  <Link
                    href={`/resources/${item.id}`}
                    className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                  >
                    {item.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {item.subjectName} · {item.branchName}
                  </p>
                  <p className="mt-1.5 font-mono text-xs text-[var(--text-primary)]">
                    {item.downloadCount} downloads · {item.helpfulCount} helpful
                  </p>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--glass-stroke)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    <th className="py-2.5 pr-4">Resource</th>
                    <th className="py-2.5 pr-4">Subject</th>
                    <th className="py-2.5 pr-4">Branch</th>
                    <th className="py-2.5 pr-4 text-right">Downloads</th>
                    <th className="py-2.5 text-right">Helpful</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-stroke)]">
                  {bundle.topDownloadedResources.map((item) => (
                    <tr key={item.id} className="hover:bg-[var(--glass-surface-subtle)]">
                      <td className="py-3 pr-4 font-medium text-[var(--text-primary)]">
                        <Link href={`/resources/${item.id}`} className="hover:text-[var(--accent)] hover:underline">
                          {item.title}
                        </Link>
                      </td>
                      <td className="py-3 pr-4 text-[var(--text-secondary)]">{item.subjectName}</td>
                      <td className="py-3 pr-4 text-[var(--text-secondary)]">{item.branchName}</td>
                      <td className="py-3 pr-4 text-right font-mono font-semibold text-[var(--text-primary)]">
                        <span className="inline-flex items-center gap-1">
                          <Download className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                          {item.downloadCount}
                        </span>
                      </td>
                      <td className="py-3 text-right font-mono text-[var(--text-secondary)]">
                        {item.helpfulCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="rounded-2xl border border-dashed border-[var(--glass-stroke)] p-6 text-center text-xs text-[var(--text-secondary)]">
            No approved resource download data recorded yet.
          </p>
        )}
      </div>
    </div>
  );
}
