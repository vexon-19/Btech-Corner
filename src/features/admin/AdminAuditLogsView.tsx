'use client';

import React, { useMemo, useState } from 'react';
import {
  FileClock,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { cn } from '@/lib/utils';
import type { AdminAuditLogItem } from '@/types/admin';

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

export function AdminAuditLogsView({
  initialLogs,
}: {
  initialLogs: AdminAuditLogItem[];
}) {
  const [logs, setLogs] = useState<AdminAuditLogItem[]>(initialLogs);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionGroup, setActionGroup] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionGroup) {
        const prefixes = actionGroup.split(',').filter(Boolean);
        if (!prefixes.some((p) => log.action.startsWith(p))) return false;
      }
      if (q) {
        const matches =
          log.actorName.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q) ||
          log.targetTable.toLowerCase().includes(q) ||
          (log.targetId?.toLowerCase().includes(q) ?? false) ||
          (log.reason?.toLowerCase().includes(q) ?? false);
        if (!matches) return false;
      }
      return true;
    });
  }, [actionGroup, logs, searchQuery]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshError(null);
    try {
      const res = await fetch('/api/admin/audit-logs?limit=250', {
        cache: 'no-store',
      });
      const json = (await res.json()) as { logs?: AdminAuditLogItem[]; error?: string };
      if (!res.ok) {
        setRefreshError(json.error || 'Could not refresh audit logs.');
        return;
      }
      setLogs(json.logs ?? []);
    } catch {
      setRefreshError('Network error while refreshing audit logs.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
            Compliance & Traceability
          </p>
          <h2 className="font-serif text-2xl font-normal text-[var(--text-primary)]">
            Immutable Admin Audit Logs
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
          <span>Refresh Logs</span>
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

      {/* Append-only notice */}
      <div className="liquid-panel flex items-center gap-3 border border-[var(--accent-border)] px-4 py-3 text-xs text-[var(--text-secondary)]">
        <Lock
          className="h-4 w-4 shrink-0 text-[var(--accent)]"
          aria-hidden="true"
        />
        <span>
          Audit log entries are append-only at the database layer (`prevent_audit_log_mutation`)
          to guarantee accountability across resource approvals, student
          suspensions, role assignments, announcements, and platform settings.
        </span>
      </div>

      {/* Filters */}
      <section className="liquid-panel p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative md:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search actor, action, target ID, table, or reason..."
              className="liquid-input py-2 pl-9 pr-3 text-xs"
            />
          </div>

          <select
            value={actionGroup}
            onChange={(e) => setActionGroup(e.target.value)}
            aria-label="Filter by audit event category"
            className="liquid-input py-2 px-3 text-xs"
          >
            <option value="">All Event Categories</option>
            <option value="admin.">Admin Logins & Security</option>
            <option value="student.">Student Suspensions & Restores</option>
            <option value="resource.">Resource Approvals & Deletions</option>
            <option value="discussion.,comment.">Community Moderation</option>
            <option value="report.">Reports Center Actions</option>
            <option value="bug_report.">Bug Reports</option>
            <option value="announcement.">Announcements</option>
            <option value="college.,college_request.">Colleges & Directory</option>
            <option value="college_rep.,rep.">College Representatives</option>
            <option value="event.,opportunity.">Events & Opportunities</option>
            <option value="team.,project.">Teams & Projects</option>
            <option value="verification.">Student Verification</option>
            <option value="shree.">SHREE AI Admin</option>
            <option value="role.">Role Changes</option>
            <option value="catalog.,platform.">Platform Settings & Catalog</option>
          </select>
        </div>
      </section>

      {/* Mobile Cards + Desktop Table */}
      <div className="liquid-panel overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
            No audit log entries match your filters.
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="divide-y divide-[var(--glass-stroke)] md:hidden">
              {filtered.map((entry) => (
                <div key={entry.id} className="space-y-2 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)]">
                      {entry.action}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {formatTimestamp(entry.createdAt)}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    {entry.actorName}{' '}
                    <span className="font-mono text-[11px] font-normal uppercase text-[var(--text-muted)]">
                      · {entry.actorRole.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {entry.reason || 'No note recorded'}
                  </p>
                  <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                    {entry.targetTable}
                    {entry.targetId ? ` · ${entry.targetId.slice(0, 12)}` : ''}
                  </p>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="px-4 py-3 font-semibold">Timestamp</th>
                <th className="px-4 py-3 font-semibold">Actor</th>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Target</th>
                <th className="px-4 py-3 font-semibold">Reason & Changes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--glass-stroke)]">
              {filtered.map((entry) => {
                const metadataKeys = Object.keys(entry.metadata || {});
                return (
                  <tr
                    key={entry.id}
                    className="align-top transition-colors hover:bg-[var(--glass-surface-subtle)]"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <FileClock
                          className="h-3.5 w-3.5 text-[var(--text-muted)]"
                          aria-hidden="true"
                        />
                        {formatTimestamp(entry.createdAt)}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--text-primary)]">
                        {entry.actorName}
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2 py-0.5 font-mono text-[9px] uppercase text-[var(--text-muted)]">
                        <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                        {entry.actorRole.replace('_', ' ')}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)]">
                        {entry.action}
                      </span>
                    </td>

                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-secondary)]">
                      <div>{entry.targetTable}</div>
                      {entry.targetId && (
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {entry.targetId}
                        </div>
                      )}
                    </td>

                    <td className="max-w-sm px-4 py-3 text-xs text-[var(--text-secondary)]">
                      {entry.reason ? (
                        <p className="text-[var(--text-primary)]">{entry.reason}</p>
                      ) : (
                        <p className="italic text-[var(--text-muted)]">No note recorded</p>
                      )}

                      {entry.requestId && (
                        <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">
                          Req ID: {entry.requestId.slice(0, 12)}
                        </p>
                      )}

                      {(entry.previousValue || entry.newValue) && (
                        <details className="mt-1.5">
                          <summary className="cursor-pointer font-mono text-[10px] text-emerald-600 hover:underline dark:text-emerald-400">
                            View State Diff (Before → After)
                          </summary>
                          <div className="mt-1 grid gap-1.5 rounded-lg border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-2 font-mono text-[10px]">
                            {entry.previousValue && (
                              <div>
                                <span className="text-red-500">Before:</span>{' '}
                                <span className="text-[var(--text-secondary)]">
                                  {JSON.stringify(entry.previousValue)}
                                </span>
                              </div>
                            )}
                            {entry.newValue && (
                              <div>
                                <span className="text-emerald-500">After:</span>{' '}
                                <span className="text-[var(--text-primary)]">
                                  {JSON.stringify(entry.newValue)}
                                </span>
                              </div>
                            )}
                          </div>
                        </details>
                      )}

                      {metadataKeys.length > 0 && (
                        <details className="mt-1.5">
                          <summary className="cursor-pointer font-mono text-[10px] text-[var(--accent)] hover:underline">
                            View payload ({metadataKeys.length} fields)
                          </summary>
                          <pre className="mt-1 overflow-x-auto rounded-lg border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-2 font-mono text-[10px] text-[var(--text-secondary)]">
                            {JSON.stringify(entry.metadata, null, 2)}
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
    </div>
  );
}
