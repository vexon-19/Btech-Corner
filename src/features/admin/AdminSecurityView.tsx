'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Ban,
  FileWarning,
  Lock,
  MailCheck,
  MailWarning,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { cn } from '@/lib/utils';
import type { AdminSecurityBundle } from '@/types/admin';

function formatTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function EventSeverityBadge({
  severity,
}: {
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
}) {
  const styles =
    severity === 'critical'
      ? 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300'
      : severity === 'high'
        ? 'border-orange-500/35 bg-orange-500/12 text-orange-700 dark:text-orange-300'
        : severity === 'medium'
          ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
          : severity === 'low'
            ? 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300'
            : 'border-slate-400/30 bg-slate-500/10 text-[var(--text-secondary)]';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
        styles,
      )}
    >
      {severity}
    </span>
  );
}

export function AdminSecurityView({
  initialBundle,
}: {
  initialBundle: AdminSecurityBundle & { migrationReady: boolean };
}) {
  const router = useRouter();
  const [bundle, setBundle] = useState(initialBundle);
  const [activeTab, setActiveTab] = useState<'events' | 'access_logs'>('events');
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<'' | 'allowed' | 'denied'>('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bundle.events.filter((ev) => {
      if (severityFilter && ev.severity !== severityFilter) return false;
      if (q) {
        const matches =
          ev.eventType.toLowerCase().includes(q) ||
          ev.summary.toLowerCase().includes(q) ||
          (ev.actorName?.toLowerCase().includes(q) ?? false) ||
          (ev.actorEmail?.toLowerCase().includes(q) ?? false) ||
          (ev.targetPath?.toLowerCase().includes(q) ?? false);
        if (!matches) return false;
      }
      return true;
    });
  }, [bundle.events, searchQuery, severityFilter]);

  const filteredAccessLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bundle.accessLogs.filter((log) => {
      if (outcomeFilter && log.outcome !== outcomeFilter) return false;
      if (q) {
        const matches =
          log.resourceTitle.toLowerCase().includes(q) ||
          (log.userName?.toLowerCase().includes(q) ?? false) ||
          log.accessMode.toLowerCase().includes(q) ||
          (log.reasonCode?.toLowerCase().includes(q) ?? false);
        if (!matches) return false;
      }
      return true;
    });
  }, [bundle.accessLogs, outcomeFilter, searchQuery]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshError(null);
    try {
      const res = await fetch('/api/admin/security', { cache: 'no-store' });
      const next = (await res.json()) as AdminSecurityBundle & {
        migrationReady: boolean;
        error?: string;
      };
      if (!res.ok) {
        setRefreshError(next.error || 'Could not refresh security telemetry.');
        return;
      }
      setBundle(next);
      router.refresh();
    } catch {
      setRefreshError('Network error while refreshing security telemetry.');
    } finally {
      setRefreshing(false);
    }
  };

  const kpis = [
    {
      label: 'Security Events (24h)',
      value: bundle.summary.totalEvents24h,
      icon: ShieldCheck,
      accent: 'text-[var(--accent)]',
    },
    {
      label: 'High / Critical Alerts (24h)',
      value: bundle.summary.highCriticalEvents24h,
      icon: ShieldAlert,
      accent: 'text-red-500',
    },
    {
      label: 'Blocked Downloads (24h)',
      value: bundle.summary.blockedDownloads24h,
      icon: Lock,
      accent: 'text-amber-500',
    },
    {
      label: 'Failed Logins (24h)',
      value: bundle.summary.failedLogins24h,
      icon: Ban,
      accent: 'text-orange-500',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
            Defense &amp; Telemetry
          </p>
          <h2 className="font-serif text-2xl font-normal text-[var(--text-primary)]">
            Security Monitoring &amp; Access Logs
          </h2>
        </div>

        <LiquidButton
          type="button"
          variant="secondary"
          size="sm"
          loading={refreshing}
          onClick={handleRefresh}
          className="rounded-full"
        >
          <RefreshCw
            className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')}
            aria-hidden="true"
          />
          <span>Refresh Telemetry</span>
        </LiquidButton>
      </div>

      {refreshError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300"
        >
          {refreshError}
        </div>
      )}

      {!bundle.migrationReady && (
        <div className="liquid-panel flex items-start gap-3 border border-amber-500/40 bg-amber-500/10 px-4 py-3.5 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              SQL migration 0010_security_bug_reports_and_controls.sql has not been applied yet.
            </p>
            <p className="mt-0.5 opacity-90">
              Apply <code>supabase/migrations/0010_security_bug_reports_and_controls.sql</code> in
              Supabase SQL Editor to persist <code>security_events</code> and{' '}
              <code>resource_access_logs</code>.
            </p>
          </div>
        </div>
      )}

      {/* Email Alert Dispatch Status Banner */}
      <div
        className={cn(
          'liquid-panel flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-xs',
          bundle.summary.emailConfigured
            ? 'border-emerald-500/35 bg-emerald-500/8 text-emerald-800 dark:text-emerald-200'
            : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200',
        )}
      >
        <div className="flex items-start gap-2.5">
          {bundle.summary.emailConfigured ? (
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <MailWarning className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <div>
            <p className="font-semibold">
              {bundle.summary.emailConfigured
                ? `Email alerts active via Resend → ${bundle.summary.alertRecipient}`
                : `Email provider unconfigured (RESEND_API_KEY missing on server)`}
            </p>
            <p className="mt-0.5 opacity-90">
              {bundle.summary.emailConfigured
                ? 'Critical security alerts and bug notifications deliver to the configured operations address.'
                : `Security events still log inside Postgres, but email delivery to ${bundle.summary.alertRecipient} requires setting RESEND_API_KEY on the server.`}
            </p>
          </div>
        </div>

        <Link
          href="/admin/settings"
          className="rounded-full border border-current/25 bg-[var(--glass-surface-strong)] px-3.5 py-1.5 text-[11px] font-semibold hover:opacity-90"
        >
          Configure Alert Toggles →
        </Link>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="liquid-panel p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {kpi.label}
                </span>
                <Icon className={cn('h-4 w-4', kpi.accent)} aria-hidden="true" />
              </div>
              <p className="mt-2 font-serif text-3xl font-medium text-[var(--text-primary)]">
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('events')}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-all',
              activeTab === 'events'
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-[var(--glass-glow)]'
                : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
            )}
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Security Events ({bundle.events.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('access_logs')}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-all',
              activeTab === 'access_logs'
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-[var(--glass-glow)]'
                : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
            )}
          >
            <FileWarning className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download &amp; Preview Access Logs ({bundle.accessLogs.length})</span>
          </button>
        </div>
      </div>

      <section className="liquid-panel p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative md:col-span-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'events'
                  ? 'Search event type, actor, email, path, or summary...'
                  : 'Search resource title, user, access mode, or reason code...'
              }
              className="liquid-input py-2 pr-3 pl-9 text-xs"
            />
          </div>

          {activeTab === 'events' ? (
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              aria-label="Filter security events by severity"
              className="liquid-input px-3 py-2 text-xs"
            >
              <option value="">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
              <option value="info">Info</option>
            </select>
          ) : (
            <select
              value={outcomeFilter}
              onChange={(e) =>
                setOutcomeFilter(e.target.value as '' | 'allowed' | 'denied')
              }
              aria-label="Filter access logs by outcome"
              className="liquid-input px-3 py-2 text-xs"
            >
              <option value="">All Outcomes</option>
              <option value="denied">Denied / Blocked Only</option>
              <option value="allowed">Allowed Only</option>
            </select>
          )}
        </div>
      </section>

      {/* Security Events Feed */}
      {activeTab === 'events' ? (
        <div className="liquid-panel overflow-hidden">
          {filteredEvents.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
              No security events match your current filters.
            </div>
          ) : (
            <>
              {/* Mobile Card List */}
              <div className="divide-y divide-[var(--glass-stroke)] md:hidden">
                {filteredEvents.map((ev) => (
                  <div key={ev.id} className="space-y-2 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <EventSeverityBadge severity={ev.severity} />
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        {formatTimestamp(ev.createdAt)}
                      </span>
                    </div>
                    <p className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                      {ev.eventType}
                    </p>
                    <p className="text-sm text-[var(--text-primary)]">{ev.summary}</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {ev.actorName || ev.actorEmail || 'Unauthenticated / System'}
                      {ev.targetPath ? ` · ${ev.targetPath}` : ''}
                    </p>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[840px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Severity &amp; Type</th>
                  <th className="px-4 py-3">Actor / Target</th>
                  <th className="px-4 py-3">Summary &amp; Telemetry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-stroke)]">
                {filteredEvents.map((ev) => {
                  const metaKeys = Object.keys(ev.metadata || {});
                  return (
                    <tr
                      key={ev.id}
                      className="align-top transition-colors hover:bg-[var(--glass-surface-subtle)]"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--text-secondary)]">
                        {formatTimestamp(ev.createdAt)}
                      </td>
                      <td className="px-4 py-3 space-y-1.5">
                        <div>
                          <EventSeverityBadge severity={ev.severity} />
                        </div>
                        <p className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                          {ev.eventType}
                        </p>
                        {ev.emailAlertSent && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                            <MailCheck className="h-3 w-3" aria-hidden="true" />
                            Alert Emailed
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[var(--text-secondary)]">
                        <p className="font-medium text-[var(--text-primary)]">
                          {ev.actorName || ev.actorEmail || 'Unauthenticated / System'}
                        </p>
                        {ev.targetPath && (
                          <p className="font-mono text-[10px] text-[var(--text-muted)]">
                            {ev.targetPath}
                          </p>
                        )}
                        {ev.ipHash && (
                          <p className="font-mono text-[10px] text-[var(--text-muted)]">
                            IP Hash: {ev.ipHash}
                          </p>
                        )}
                      </td>
                      <td className="max-w-md px-4 py-3 text-xs text-[var(--text-secondary)]">
                        <p className="text-[var(--text-primary)]">{ev.summary}</p>
                        {metaKeys.length > 0 && (
                          <details className="mt-1.5">
                            <summary className="cursor-pointer font-mono text-[10px] text-[var(--accent)] hover:underline">
                              Inspect metadata ({metaKeys.length} keys)
                            </summary>
                            <pre className="mt-1 overflow-x-auto rounded-lg border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-2 font-mono text-[10px]">
                              {JSON.stringify(ev.metadata, null, 2)}
                            </pre>
                          </details>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        /* Resource Access & Download Logs */
        <div className="liquid-panel overflow-hidden">
          {filteredAccessLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
              No resource download or preview access logs recorded yet.
            </div>
          ) : (
            <>
              {/* Mobile Card List */}
              <div className="divide-y divide-[var(--glass-stroke)] md:hidden">
                {filteredAccessLogs.map((log) => (
                  <div key={log.id} className="space-y-1.5 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase',
                            log.outcome === 'denied'
                              ? 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                          )}
                        >
                          {log.outcome}
                        </span>
                        <span className="rounded-full border border-[var(--glass-stroke)] px-2 py-0.5 font-mono text-[11px] uppercase text-[var(--text-secondary)]">
                          {log.accessMode}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        {formatTimestamp(log.createdAt)}
                      </span>
                    </div>
                    <Link
                      href={`/resources/${encodeURIComponent(log.resourceId)}`}
                      className="block text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                    >
                      {log.resourceTitle}
                    </Link>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {log.userName || 'Guest'}
                      {log.reasonCode ? ` · ${log.reasonCode}` : ''}
                    </p>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Outcome &amp; Mode</th>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Reason Code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-stroke)]">
                {filteredAccessLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="align-top transition-colors hover:bg-[var(--glass-surface-subtle)]"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--text-secondary)]">
                      {formatTimestamp(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase',
                            log.outcome === 'denied'
                              ? 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                          )}
                        >
                          {log.outcome}
                        </span>
                        <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--text-secondary)]">
                          {log.accessMode}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                      <Link
                        href={`/resources/${encodeURIComponent(log.resourceId)}`}
                        className="hover:text-[var(--accent)] hover:underline"
                      >
                        {log.resourceTitle}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      <p>{log.userName || 'Guest / Unauthenticated'}</p>
                      {log.ipHash && (
                        <p className="font-mono text-[10px] text-[var(--text-muted)]">
                          IP Hash: {log.ipHash}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-muted)]">
                      {log.reasonCode || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
