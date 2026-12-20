'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  MailCheck,
  MailWarning,
  Paperclip,
  RefreshCw,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { cn } from '@/lib/utils';
import {
  BUG_REPORT_CATEGORIES,
  formatBugCategoryLabel,
} from '@/lib/validations/bug-report';
import type {
  AdminBugReportItem,
  BugReportSeverity,
  BugReportStatus,
  StaffMemberItem,
} from '@/types/admin';

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16);
  }
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function BugStatusBadge({ status }: { status: BugReportStatus }) {
  const styles =
    status === 'resolved'
      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
      : status === 'rejected'
        ? 'border-slate-400/35 bg-slate-500/12 text-[var(--text-secondary)]'
        : status === 'in_progress'
          ? 'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300'
          : status === 'under_review'
            ? 'border-blue-500/35 bg-blue-500/12 text-blue-700 dark:text-blue-300'
            : 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
        styles,
      )}
    >
      {status.replace('_', ' ')}
    </span>
  );
}

function SeverityBadge({ severity }: { severity: BugReportSeverity }) {
  const styles =
    severity === 'critical'
      ? 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300'
      : severity === 'high'
        ? 'border-orange-500/35 bg-orange-500/12 text-orange-700 dark:text-orange-300'
        : severity === 'medium'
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

export function AdminBugReportsView({
  initialReports,
  staffOptions,
  migrationReady: initialMigrationReady,
}: {
  initialReports: AdminBugReportItem[];
  staffOptions: StaffMemberItem[];
  migrationReady: boolean;
}) {
  const router = useRouter();
  const [reports, setReports] = useState<AdminBugReportItem[]>(initialReports);
  const [migrationReady, setMigrationReady] = useState(initialMigrationReady);
  const [statusTab, setStatusTab] = useState<'all' | BugReportStatus>('all');
  const [severityFilter, setSeverityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<BugReportStatus>('under_review');
  const [draftAssignedTo, setDraftAssignedTo] = useState('');
  const [draftAdminNotes, setDraftAdminNotes] = useState('');
  const [draftResolutionNotes, setDraftResolutionNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const counts = useMemo(() => {
    const map: Record<'all' | BugReportStatus, number> = {
      all: reports.length,
      new: 0,
      under_review: 0,
      in_progress: 0,
      resolved: 0,
      rejected: 0,
    };
    for (const r of reports) {
      map[r.status] += 1;
    }
    return map;
  }, [reports]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusTab !== 'all' && r.status !== statusTab) return false;
      if (severityFilter && r.severity !== severityFilter) return false;
      if (categoryFilter && r.category !== categoryFilter) return false;
      if (q) {
        const matches =
          r.reportCode.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          (r.reporterName?.toLowerCase().includes(q) ?? false) ||
          (r.reporterEmail?.toLowerCase().includes(q) ?? false) ||
          (r.pageUrl?.toLowerCase().includes(q) ?? false);
        if (!matches) return false;
      }
      return true;
    });
  }, [categoryFilter, reports, searchQuery, severityFilter, statusTab]);

  const startEditing = (item: AdminBugReportItem) => {
    setEditingId(item.id);
    setDraftStatus(item.status === 'new' ? 'under_review' : item.status);
    setDraftAssignedTo(item.assignedTo ?? '');
    setDraftAdminNotes(item.adminNotes ?? '');
    setDraftResolutionNotes(item.resolutionNotes ?? '');
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/admin/bug-reports', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as {
          bugReports: AdminBugReportItem[];
          migrationReady: boolean;
        };
        setReports(json.bugReports);
        setMigrationReady(json.migrationReady);
      }
      router.refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSave = async (reportId: string) => {
    setBusy(true);
    setToast(null);
    try {
      const res = await fetch(`/api/admin/bug-reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: draftStatus,
          assignedTo: draftAssignedTo || null,
          adminNotes: draftAdminNotes.trim(),
          resolutionNotes: draftResolutionNotes.trim(),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        status?: BugReportStatus;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setToast({ type: 'err', text: json.error || 'Could not update bug report.' });
        return;
      }

      const assignedStaff = staffOptions.find((s) => s.id === draftAssignedTo) ?? null;
      const nextStatus = json.status ?? draftStatus;

      setReports((prev) =>
        prev.map((item) =>
          item.id === reportId
            ? {
                ...item,
                status: nextStatus,
                assignedTo: draftAssignedTo || null,
                assignedToName: assignedStaff?.fullName ?? null,
                adminNotes: draftAdminNotes.trim() || null,
                resolutionNotes: draftResolutionNotes.trim() || null,
                reviewedAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              }
            : item,
        ),
      );
      setEditingId(null);
      setToast({ type: 'ok', text: json.message || 'Bug report updated.' });
      router.refresh();
    } catch {
      setToast({ type: 'err', text: 'Network error saving bug report update.' });
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: 'all' | BugReportStatus; label: string }> = [
    { id: 'all', label: 'All Reports' },
    { id: 'new', label: 'New' },
    { id: 'under_review', label: 'Under Review' },
    { id: 'in_progress', label: 'In Progress' },
    { id: 'resolved', label: 'Resolved' },
    { id: 'rejected', label: 'Rejected' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
            Quality &amp; Diagnostics
          </p>
          <h2 className="font-serif text-2xl font-normal text-[var(--text-primary)]">
            Platform Bug Reports
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toast && (
            <div
              role="status"
              className={cn(
                'flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium',
                toast.type === 'err'
                  ? 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300'
                  : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
              )}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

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
            <span>Refresh</span>
          </LiquidButton>
        </div>
      </div>

      {!migrationReady && (
        <div className="liquid-panel flex items-start gap-3 border border-amber-500/40 bg-amber-500/10 px-4 py-3.5 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              SQL migration 0010_security_bug_reports_and_controls.sql has not been applied yet.
            </p>
            <p className="mt-0.5 opacity-90">
              Run <code>supabase/migrations/0010_security_bug_reports_and_controls.sql</code> in the
              Supabase SQL Editor to enable <code>bug_reports</code> storage and private attachment uploads.
            </p>
          </div>
        </div>
      )}

      {/* Status Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((tab) => {
          const active = statusTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all',
                active
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-[var(--glass-glow)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <span>{tab.label}</span>
              <span className="rounded-full bg-[var(--glass-surface-strong)] px-2 py-0.5 font-mono text-[10px]">
                {counts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <section className="liquid-panel p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code (BUG-...), title, reporter, URL, or description..."
              className="liquid-input py-2 pr-3 pl-9 text-xs"
            />
          </div>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            aria-label="Filter by severity"
            className="liquid-input px-3 py-2 text-xs"
          >
            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="liquid-input px-3 py-2 text-xs"
          >
            <option value="">All Categories</option>
            {BUG_REPORT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Bug Report List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="liquid-panel p-10 text-center text-xs text-[var(--text-secondary)]">
            <Bug className="mx-auto mb-2 h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
            <p>No bug reports match the current filters.</p>
          </div>
        ) : (
          filtered.map((report) => {
            const isEditing = editingId === report.id;
            return (
              <article key={report.id} className="liquid-panel space-y-4 p-5">
                <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                        {report.reportCode}
                      </span>
                      <BugStatusBadge status={report.status} />
                      <SeverityBadge severity={report.severity} />
                      <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                        {formatBugCategoryLabel(report.category)}
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px]',
                          report.emailDeliveryStatus === 'sent'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : report.emailDeliveryStatus === 'failed'
                              ? 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
                              : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
                        )}
                      >
                        {report.emailDeliveryStatus === 'sent' ? (
                          <MailCheck className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <MailWarning className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>
                          Email:{' '}
                          {report.emailDeliveryStatus === 'unconfigured'
                            ? 'Not configured'
                            : report.emailDeliveryStatus}
                        </span>
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      {report.title}
                    </h3>

                    <p className="whitespace-pre-line text-xs leading-relaxed text-[var(--text-secondary)]">
                      {report.description}
                    </p>

                    {(report.stepsToReproduce ||
                      report.expectedBehavior ||
                      report.actualBehavior) && (
                      <div className="grid gap-2.5 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-[11px] sm:grid-cols-3">
                        {report.stepsToReproduce && (
                          <div>
                            <p className="font-semibold text-[var(--text-primary)]">
                              Steps to Reproduce
                            </p>
                            <p className="mt-0.5 whitespace-pre-line text-[var(--text-secondary)]">
                              {report.stepsToReproduce}
                            </p>
                          </div>
                        )}
                        {report.expectedBehavior && (
                          <div>
                            <p className="font-semibold text-[var(--text-primary)]">
                              Expected Behavior
                            </p>
                            <p className="mt-0.5 whitespace-pre-line text-[var(--text-secondary)]">
                              {report.expectedBehavior}
                            </p>
                          </div>
                        )}
                        {report.actualBehavior && (
                          <div>
                            <p className="font-semibold text-[var(--text-primary)]">
                              Actual Behavior
                            </p>
                            <p className="mt-0.5 whitespace-pre-line text-[var(--text-secondary)]">
                              {report.actualBehavior}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                      <span>
                        Reporter:{' '}
                        <strong className="font-medium text-[var(--text-secondary)]">
                          {report.reporterName || 'Anonymous Guest'}
                        </strong>
                        {report.reporterEmail ? ` (${report.reporterEmail})` : ''}
                      </span>
                      <span>Submitted: {formatDateTime(report.createdAt)}</span>
                      {report.pageUrl && (
                        <span className="font-mono text-[10px]">
                          URL: <span className="text-[var(--text-secondary)]">{report.pageUrl}</span>
                        </span>
                      )}
                      {report.browserInfo && (
                        <span className="truncate max-w-xs" title={report.browserInfo}>
                          Env: {report.browserInfo}
                        </span>
                      )}
                      {report.assignedToName && (
                        <span>Assigned: {report.assignedToName}</span>
                      )}
                    </div>

                    {report.attachmentPath && (
                      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-2 text-[11px]">
                        <Paperclip className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        <span className="font-medium text-[var(--text-primary)]">
                          {report.attachmentName || 'Attachment'}
                        </span>
                        {report.attachmentSize ? (
                          <span className="font-mono text-[10px] text-[var(--text-muted)]">
                            ({formatBytes(report.attachmentSize)})
                          </span>
                        ) : null}
                        <div className="ml-auto flex items-center gap-2">
                          <a
                            href={`/api/admin/bug-reports/${encodeURIComponent(report.id)}/attachment`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)] hover:border-[var(--accent)]"
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            <span>Inspect</span>
                          </a>
                          <a
                            href={`/api/admin/bug-reports/${encodeURIComponent(report.id)}/attachment?download=1`}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            <span>Download</span>
                          </a>
                        </div>
                      </div>
                    )}

                    {(report.adminNotes || report.resolutionNotes) && !isEditing && (
                      <div className="space-y-1.5">
                        {report.adminNotes && (
                          <p className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                            <strong className="text-[var(--text-primary)]">Admin Triage Notes:</strong>{' '}
                            {report.adminNotes}
                          </p>
                        )}
                        {report.resolutionNotes && (
                          <p className="flex items-start gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                            <CheckCircle2
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                              aria-hidden="true"
                            />
                            <span>
                              <strong className="text-[var(--text-primary)]">Resolution Note:</strong>{' '}
                              {report.resolutionNotes}
                            </span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : startEditing(report))}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent)]"
                    >
                      <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isEditing ? 'Close Triage' : 'Triage / Update'}</span>
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="space-y-3 border-t border-[var(--glass-stroke)] pt-4">
                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                          Status
                        </label>
                        <select
                          value={draftStatus}
                          onChange={(e) => setDraftStatus(e.target.value as BugReportStatus)}
                          className="liquid-input px-3 py-2 text-xs"
                        >
                          <option value="new">New</option>
                          <option value="under_review">Under Review</option>
                          <option value="in_progress">In Progress</option>
                          <option value="resolved">Resolved</option>
                          <option value="rejected">Rejected / Won&apos;t Fix</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                          Assigned Staff Member
                        </label>
                        <select
                          value={draftAssignedTo}
                          onChange={(e) => setDraftAssignedTo(e.target.value)}
                          className="liquid-input px-3 py-2 text-xs"
                        >
                          <option value="">Unassigned</option>
                          {staffOptions.map((member) => (
                            <option key={member.id} value={member.id}>
                              {member.fullName} ({member.role.replace('_', ' ')})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                          Internal Admin Notes
                        </label>
                        <textarea
                          rows={2}
                          value={draftAdminNotes}
                          onChange={(e) => setDraftAdminNotes(e.target.value)}
                          placeholder="Root cause, reproduction outcome, commit/PR note..."
                          className="liquid-input p-2.5 text-xs"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                          Resolution Summary (sent when marked Resolved / Rejected)
                        </label>
                        <textarea
                          rows={2}
                          value={draftResolutionNotes}
                          onChange={(e) => setDraftResolutionNotes(e.target.value)}
                          placeholder="Note shown to the student uploader when closed..."
                          className="liquid-input p-2.5 text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setEditingId(null)}
                        className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-4 py-1.5 text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Cancel
                      </button>
                      <LiquidButton
                        type="button"
                        variant="primary"
                        size="sm"
                        loading={busy}
                        onClick={() => handleSave(report.id)}
                        className="rounded-full"
                      >
                        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        <span>Save Bug Triage</span>
                      </LiquidButton>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
