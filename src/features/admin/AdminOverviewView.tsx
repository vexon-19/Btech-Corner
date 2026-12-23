'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Ban,
  BookOpenCheck,
  Bug,
  Clock3,
  Download,
  FileWarning,
  GraduationCap,
  Layers,
  Loader2,
  MessageSquare,
  ShieldAlert,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { AdminActivityChart, AdminHorizontalBarList } from '@/components/admin/AdminCharts';
import { AnimatedCounter, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';
import { cn } from '@/lib/utils';
import type { AdminAnalyticsBundle, AdminDateRange } from '@/types/admin';

const RANGE_OPTIONS: { value: AdminDateRange; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: '90d', label: '90 Days' },
  { value: 'all', label: 'All Time' },
];

export function AdminOverviewView({
  initialBundle,
  adminName,
}: {
  initialBundle: AdminAnalyticsBundle;
  adminName: string;
}) {
  const [bundle, setBundle] = useState<AdminAnalyticsBundle>(initialBundle);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const handleRangeChange = async (range: AdminDateRange) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/admin/analytics?range=${range}`, { cache: 'no-store' });
      const json = (await res.json()) as AdminAnalyticsBundle & { error?: string };
      if (!res.ok || !json.summary) {
        setLoadError(json.error || 'Could not refresh analytics for this date range.');
        return;
      }
      setBundle(json);
    } catch {
      setLoadError('Network error while refreshing analytics. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const s = bundle.summary;

  const kpis = [
    {
      label: 'Total Students',
      value: s.totalStudents,
      sub: `${s.newRegistrations} new in selected range`,
      icon: Users,
      href: '/admin/students',
    },
    {
      label: 'Active Students',
      value: s.activeStudents,
      sub: 'With uploads, posts, replies, votes, or downloads',
      icon: Activity,
      href: '/admin/analytics',
    },
    {
      label: 'New Registrations',
      value: s.newRegistrations,
      sub: 'Verified or pending student signups',
      icon: UserPlus,
      href: '/admin/students',
    },
    {
      label: 'Approved Resources',
      value: s.approvedResources,
      sub: 'Published in academic library',
      icon: BookOpenCheck,
      href: '/admin/resources',
    },
    {
      label: 'Pending Resources',
      value: s.pendingResources,
      sub: 'Awaiting moderation approval',
      icon: Clock3,
      href: '/admin/resources',
    },
    {
      label: 'Rejected Resources',
      value: s.rejectedResources,
      sub: 'Declined with revision feedback',
      icon: XCircle,
      href: '/admin/resources',
    },
    {
      label: 'Community Discussions',
      value: s.totalDiscussions,
      sub: `${s.totalReplies} peer replies recorded`,
      icon: MessageSquare,
      href: '/admin/community',
    },
    {
      label: 'Total Downloads',
      value: s.totalDownloads,
      sub: 'Verified library downloads',
      icon: Download,
      href: '/admin/analytics',
    },
    {
      label: 'Reported Content',
      value: s.totalReports,
      sub: `${s.openReports} open / under review`,
      icon: FileWarning,
      href: '/admin/reports',
    },
    {
      label: 'Open Bug Reports',
      value: s.openBugReports,
      sub: `${s.totalBugReports} logged in selected range`,
      icon: Bug,
      href: '/admin/bug-reports',
    },
    {
      label: 'Security Alerts',
      value: s.criticalSecurityEvents,
      sub: `${s.recentSecurityEvents} security events in range`,
      icon: ShieldAlert,
      href: '/admin/security',
    },
    {
      label: 'Suspended Accounts',
      value: s.suspendedAccounts,
      sub: 'Moderated inactive accounts',
      icon: Ban,
      href: '/admin/students',
    },
    {
      label: 'Active Branches',
      value: s.totalBranches,
      sub:
        s.totalBranchMappings && s.totalBranchMappings !== s.totalBranches
          ? `${s.totalBranchMappings} college-branch mappings`
          : 'Distinct canonical departments',
      icon: GraduationCap,
      href: '/admin/settings',
    },
    {
      label: 'Active Semesters',
      value: s.totalSemesters,
      sub: 'Curriculum terms enabled',
      icon: Layers,
      href: '/admin/settings',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Date Filter Controls */}
      <div className="liquid-card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-end sm:gap-4 sm:p-8">
        <div>
          <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-[var(--accent)] sm:text-[11px]">
            Live Platform Telemetry
          </p>
          <h1 className="mt-1 font-serif text-2xl font-medium text-[var(--text-primary)] sm:mt-1.5 sm:text-4xl">
            Welcome, {adminName.split(' ')[0]}.
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:mt-1.5 sm:text-sm">
            Verified Supabase PostgreSQL records across accounts, uploads, moderation, and discussions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {loading && <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />}
          <div
            role="group"
            aria-label="Analytics date filter"
            className="inline-flex flex-wrap rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-1"
          >
            {RANGE_OPTIONS.map((opt) => {
              const active = bundle.range === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={loading}
                  onClick={() => handleRangeChange(opt.value)}
                  className={cn(
                    'rounded-full px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition-all',
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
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
            <span>Some telemetry queries reported errors (dashboard stayed online):</span>
          </p>
          <ul className="list-inside list-disc space-y-0.5 pl-1 font-mono text-[11px]">
            {bundle.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* KPI Cards — 2-column compact grid on mobile */}
      <StaggerContainer
        immediate
        staggerDelay={0.03}
        className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4"
      >
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <StaggerItem key={item.label}>
              <Link
                href={item.href}
                className="liquid-card liquid-card-hover group flex h-full flex-col justify-between p-3.5 sm:p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[10px] font-medium tracking-[0.14em] uppercase text-[var(--text-muted)]">
                    {item.label}
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="font-serif text-3xl font-medium tabular-nums text-[var(--text-primary)]">
                    <AnimatedCounter value={item.value} />
                  </span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)]"
                    aria-hidden="true"
                  />
                </div>

                <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {item.sub}
                </p>
              </Link>
            </StaggerItem>
          );
        })}
      </StaggerContainer>

      {/* Main Trend Chart */}
      <AdminActivityChart series={bundle.series} />

      {/* Branch & Semester Distributions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <AdminHorizontalBarList
          title="Branch-Wise Distribution"
          subtitle="Distinct students and uploaded materials per college branch UUID. Toggle All to inspect every branch."
          searchable
          activeOnlyToggle
          defaultActiveOnly={bundle.branchDistribution.some(
            (b) => b.studentsCount + b.resourcesCount > 0,
          )}
          maxScrollHeightClass="max-h-[420px]"
          items={bundle.branchDistribution.map((b) => ({
            key: b.branchId,
            label: b.branchName,
            subLabel: b.collegeShortName || b.collegeName || undefined,
            value: b.studentsCount + b.resourcesCount,
            secondaryText: `${b.studentsCount} student${b.studentsCount === 1 ? '' : 's'} · ${b.resourcesCount} resource${b.resourcesCount === 1 ? '' : 's'}`,
          }))}
        />

        <AdminHorizontalBarList
          title="Semester-Wise Distribution"
          subtitle="Cohort coverage across configured semesters."
          items={bundle.semesterDistribution.map((sem) => ({
            key: String(sem.semesterId),
            label: sem.semesterLabel,
            value: sem.studentsCount + sem.resourcesCount,
            secondaryText: `${sem.studentsCount} students · ${sem.resourcesCount} uploads`,
          }))}
        />
      </div>
    </div>
  );
}
