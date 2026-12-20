'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Flag,
  Loader2,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { cn } from '@/lib/utils';
import type {
  AdminReportListItem,
  AdminReportStatus,
  StaffMemberItem,
} from '@/types/admin';

const REPORT_CATEGORIES = [
  'Spam',
  'Inappropriate content',
  'Harassment',
  'Copyright concerns',
  'Misleading resources',
  'Other',
];

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function ReportStatusBadge({ status }: { status: AdminReportStatus }) {
  const styles =
    status === 'resolved'
      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
      : status === 'dismissed'
        ? 'border-slate-400/35 bg-slate-500/12 text-[var(--text-secondary)]'
        : status === 'under_review'
          ? 'border-blue-500/35 bg-blue-500/12 text-blue-700 dark:text-blue-300'
          : 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
        styles
      )}
    >
      {status.replace('_', ' ')}
    </span>
  );
}

export function AdminReportsView({
  initialReports,
  staffOptions,
}: {
  initialReports: AdminReportListItem[];
  staffOptions: StaffMemberItem[];
}) {
  const [reports, setReports] = useState<AdminReportListItem[]>(initialReports);
  const [statusTab, setStatusTab] = useState<'all' | AdminReportStatus>('pending');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<AdminReportStatus>('under_review');
  const [draftAssignedTo, setDraftAssignedTo] = useState<string>('');
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const counts = useMemo(() => {
    const map: Record<'all' | AdminReportStatus, number> = {
      all: reports.length,
      pending: 0,
      under_review: 0,
      resolved: 0,
      dismissed: 0,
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
      if (categoryFilter) {
        const lower = r.reason.toLowerCase();
        if (categoryFilter === 'Other') {
          const standard = REPORT_CATEGORIES.slice(0, -1).some((c) =>
            lower.includes(c.toLowerCase().split(' ')[0] ?? '')
          );
          if (standard) return false;
        } else if (!lower.includes(categoryFilter.toLowerCase().split(' ')[0] ?? '')) {
          return false;
        }
      }
      if (q) {
        const matches =
          r.targetTitle.toLowerCase().includes(q) ||
          r.reason.toLowerCase().includes(q) ||
          r.details.toLowerCase().includes(q) ||
          r.reporterName.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [categoryFilter, reports, searchQuery, statusTab]);

  const startReview = (report: AdminReportListItem) => {
    setEditingId(report.id);
    setDraftStatus(report.status === 'pending' ? 'under_review' : report.status);
    setDraftAssignedTo(report.assignedTo ?? '');
    setDraftNotes(report.resolutionNotes ?? '');
  };

  const handleSave = async (reportId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: draftStatus,
          resolutionNotes: draftNotes.trim(),
          assignedTo: draftAssignedTo || null,
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setToast({ type: 'err', text: data.error || 'Failed to update report.' });
        return;
      }

      const assignedStaff =
        staffOptions.find((s) => s.id === draftAssignedTo) ?? null;

      setReports((prev) =>
        prev.map((item) =>
          item.id === reportId
            ? {
                ...item,
                status: draftStatus,
                assignedTo: draftAssignedTo || null,
                assignedToName: assignedStaff?.fullName ?? null,
                resolutionNotes: draftNotes.trim() || null,
                reviewedAt: new Date().toISOString(),
              }
            : item
        )
      );

      setToast({
        type: 'ok',
        text: data.message || 'Report decision saved.',
      });
      setEditingId(null);
    } catch {
      setToast({
        type: 'err',
        text: 'Network error saving report decision.',
      });
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: 'all' | AdminReportStatus; label: string }[] = [
    { id: 'pending', label: 'Pending' },
    { id: 'under_review', label: 'Under Review' },
    { id: 'resolved', label: 'Resolved' },
    { id: 'dismissed', label: 'Dismissed' },
    { id: 'all', label: 'All Reports' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
            Trust & Safety
          </p>
          <h2 className="font-serif text-2xl font-normal text-[var(--text-primary)]">
            Reports Center
          </h2>
        </div>

        {toast && (
          <div
            role="status"
            className={cn(
              'flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium',
              toast.type === 'err'
                ? 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300'
                : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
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
      </div>

      {/* Safeguard Callout */}
      <div className="liquid-panel flex items-start gap-3 border border-[var(--accent-border)] px-4 py-3 text-xs text-[var(--text-secondary)]">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
          aria-hidden="true"
        />
        <p>
          Submitting a report never triggers automatic user suspension. Review
          evidence notes and inspect the target item manually before taking action in{' '}
          <Link href="/admin/resources" className="font-semibold text-[var(--accent)] hover:underline">
            Resources
          </Link>
          ,{' '}
          <Link href="/admin/community" className="font-semibold text-[var(--accent)] hover:underline">
            Community
          </Link>
          , or{' '}
          <Link href="/admin/students" className="font-semibold text-[var(--accent)] hover:underline">
            Students
          </Link>
          .
        </p>
      </div>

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
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]'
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
              placeholder="Search reported item, reporter name, or details..."
              className="liquid-input py-2 pl-9 pr-3 text-xs"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by report category"
            className="liquid-input py-2 px-3 text-xs"
          >
            <option value="">All Categories</option>
            {REPORT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Reports Feed */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="liquid-panel p-10 text-center text-xs text-[var(--text-secondary)]">
            No reports match the current filter selection.
          </div>
        ) : (
          filtered.map((report) => {
            const isEditing = editingId === report.id;
            const targetHref = report.resourceId
              ? `/resources/${encodeURIComponent(report.resourceId)}`
              : report.targetDiscussionId
                ? `/community/${encodeURIComponent(report.targetDiscussionId)}`
                : null;

            return (
              <div key={report.id} className="liquid-panel p-5 space-y-4">
                <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <ReportStatusBadge status={report.status} />
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        <Flag className="h-3 w-3" aria-hidden="true" />
                        {report.targetType}
                      </span>
                      <span className="rounded-full border border-red-500/25 bg-red-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-red-700 dark:text-red-300">
                        {report.reason}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      {report.targetTitle}
                    </h3>

                    {report.details && (
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                        {report.details}
                      </p>
                    )}

                    {report.evidenceNotes && (
                      <p className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                        <strong className="text-[var(--text-primary)]">
                          Evidence Reference:
                        </strong>{' '}
                        {report.evidenceNotes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                      <span>
                        Reported by{' '}
                        <strong className="font-medium text-[var(--text-secondary)]">
                          {report.reporterName}
                        </strong>{' '}
                        on {formatDate(report.createdAt)}
                      </span>
                      {report.assignedToName && (
                        <span>Assigned to: {report.assignedToName}</span>
                      )}
                      {report.reviewedByName && (
                        <span>Last reviewed by: {report.reviewedByName}</span>
                      )}
                    </div>

                    {report.resolutionNotes && !isEditing && (
                      <div className="flex items-start gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                        <span>
                          <strong className="text-[var(--text-primary)]">
                            Resolution notes:
                          </strong>{' '}
                          {report.resolutionNotes}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    {targetHref && (
                      <Link
                        href={targetHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Inspect Target</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        isEditing ? setEditingId(null) : startReview(report)
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent)]"
                    >
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isEditing ? 'Close Review' : 'Review / Update'}</span>
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="border-t border-[var(--glass-stroke)] pt-4 space-y-3">
                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                          Workflow Status
                        </label>
                        <select
                          value={draftStatus}
                          onChange={(e) =>
                            setDraftStatus(e.target.value as AdminReportStatus)
                          }
                          className="liquid-input px-3 py-2 text-xs"
                        >
                          <option value="pending">Pending</option>
                          <option value="under_review">Under Review</option>
                          <option value="resolved">Resolved</option>
                          <option value="dismissed">Dismissed</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                          Assigned Moderator / Admin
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

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                        Resolution & Audit Notes
                      </label>
                      <textarea
                        rows={2}
                        value={draftNotes}
                        onChange={(e) => setDraftNotes(e.target.value)}
                        placeholder="Summarize verification outcome, takedown action taken, or dismissal rationale..."
                        className="liquid-input p-2.5 text-xs"
                      />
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
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        <span>Save Decision</span>
                      </LiquidButton>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
