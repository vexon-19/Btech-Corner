'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  EyeOff,
  Flag,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { LibraryResourceItem, ResourceReportItem } from '@/types/resources';
import { cn } from '@/lib/utils';

interface ModerationQueueViewProps {
  initialResources: LibraryResourceItem[];
  initialReports: ResourceReportItem[];
  moderatorName: string;
  moderatorRole: string;
}

export function ModerationQueueView({
  initialResources,
  initialReports,
  moderatorName,
  moderatorRole,
}: ModerationQueueViewProps) {
  const router = useRouter();
  const [prevInitialResources, setPrevInitialResources] = useState<LibraryResourceItem[]>(initialResources);
  const [resources, setResources] = useState<LibraryResourceItem[]>(initialResources);
  if (initialResources !== prevInitialResources) {
    setPrevInitialResources(initialResources);
    setResources(initialResources);
  }
  const [reports, setReports] = useState<ResourceReportItem[]>(initialReports);
  const [activeTab, setActiveTab] = useState<'pending_review' | 'approved' | 'rejected' | 'reports'>(
    'pending_review',
  );
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState('');
  const [permTargetId, setPermTargetId] = useState<string | null>(null);
  const [permAllowDownload, setPermAllowDownload] = useState<boolean>(true);
  const [permShowIdentity, setPermShowIdentity] = useState<boolean>(true);
  const [permReason, setPermReason] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredResources = resources.filter((r) =>
    activeTab === 'reports' ? false : r.status === activeTab,
  );

  const openPermEditor = (item: LibraryResourceItem) => {
    if (permTargetId === item.id) {
      setPermTargetId(null);
      return;
    }
    setPermTargetId(item.id);
    setPermAllowDownload(item.allowDownload);
    setPermShowIdentity(item.showIdentity);
    setPermReason(item.permissionsOverrideReason ?? '');
  };

  const handleModerate = async (
    id: string,
    action: 'approve' | 'reject',
    moderationNotes = '',
    overrideFlags?: { allowDownload: boolean; showIdentity: boolean; overrideReason: string },
  ) => {
    setBusyId(id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/moderation/resources/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          moderationNotes,
          ...(overrideFlags ?? {}),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        status?: 'approved' | 'rejected';
        resource?: {
          status: 'pending_review' | 'approved' | 'rejected';
          moderationNotes: string | null;
          allowDownload: boolean;
          showIdentity: boolean;
        };
        message?: string;
        error?: string;
      };

      if (!res.ok || !json.resource) {
        setFeedback(json.error || 'Moderation action failed.');
        return;
      }

      const confirmed = json.resource;
      setResources((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: confirmed.status,
                moderationNotes: confirmed.moderationNotes,
                allowDownload: confirmed.allowDownload,
                showIdentity: confirmed.showIdentity,
              }
            : item,
        ),
      );
      setRejectTargetId(null);
      setRejectNotes('');
      setPermTargetId(null);
      setFeedback(json.message || 'Moderation updated.');
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteResource = async (id: string) => {
    if (!window.confirm('Permanently remove this resource and its stored file?')) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/resources/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setResources((prev) => prev.filter((item) => item.id !== id));
        setFeedback('Resource permanently deleted.');
        router.refresh();
      } else {
        const json = (await res.json()) as { error?: string };
        setFeedback(json.error || 'Failed to delete resource.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveReport = async (reportId: string, action: 'resolve' | 'dismiss') => {
    setBusyId(reportId);
    try {
      const res = await fetch(`/api/moderation/reports/${reportId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        setReports((prev) =>
          prev.map((rep) =>
            rep.id === reportId
              ? { ...rep, status: action === 'resolve' ? 'resolved' : 'dismissed' }
              : rep,
          ),
        );
        setFeedback(`Report marked as ${action === 'resolve' ? 'resolved' : 'dismissed'}.`);
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = resources.filter((r) => r.status === 'pending_review').length;
  const approvedCount = resources.filter((r) => r.status === 'approved').length;
  const rejectedCount = resources.filter((r) => r.status === 'rejected').length;
  const openReportsCount = reports.filter((r) => r.status === 'open').length;

  return (
    <div className="space-y-6">
      <div className="liquid-card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--glass-stroke)] pb-5">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
              <span className="font-mono text-xs tracking-[0.18em] uppercase text-[var(--accent)]">
                Role Verified: {moderatorRole}
              </span>
            </div>
            <h1 className="mt-2 font-serif text-3xl font-medium text-[var(--text-primary)]">
              Moderation & Upload Approvals
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Signed in as {moderatorName}. Review uploaded documents and permission flags before
              publishing to the student library.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/dashboard"
              className="inline-flex h-10 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] backdrop-blur-md hover:border-[var(--accent)]"
            >
              Student Dashboard
            </Link>
            {(moderatorRole === 'admin' || moderatorRole === 'super_admin') && (
              <Link
                href="/admin"
                className="inline-flex h-10 items-center rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold uppercase tracking-wider text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)]"
              >
                Admin Panel
              </Link>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-5 flex flex-wrap gap-2">
          {(
            [
              { id: 'pending_review', label: `Pending Review (${pendingCount})` },
              { id: 'approved', label: `Approved (${approvedCount})` },
              { id: 'rejected', label: `Rejected (${rejectedCount})` },
              { id: 'reports', label: `Reports (${openReportsCount} open)` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'rounded-full border px-3.5 py-2 font-mono text-[11px] uppercase transition-all',
                activeTab === tab.id
                  ? 'border-transparent bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] text-[var(--accent-foreground)] shadow-[0_6px_16px_-6px_var(--accent-glow)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {feedback && (
          <p className="mt-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-xs text-[var(--text-primary)]">
            {feedback}
          </p>
        )}
      </div>

      {/* Resource Queue View */}
      {activeTab !== 'reports' && (
        <div className="space-y-4">
          {filteredResources.length === 0 ? (
            <div className="liquid-card p-10 text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
                No items in {activeTab.replace('_', ' ')}
              </p>
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                New student resource submissions will appear here immediately after upload.
              </p>
            </div>
          ) : (
            filteredResources.map((item) => (
              <article key={item.id} className="liquid-card liquid-card-hover p-6">
                <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--accent)]">
                      <span>{item.categoryName}</span>
                      <span>·</span>
                      <span>{item.collegeShortName}</span>
                      <span>·</span>
                      <span>{item.branchName}</span>
                      <span>·</span>
                      <span>{item.semesterLabel}</span>
                    </div>

                    <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                      {item.title}
                    </h2>
                    <p className="max-w-3xl text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.description}
                    </p>
                    <p className="font-mono text-[11px] text-[var(--text-primary)]">
                      Subject: {item.subjectName} {item.unitLabel ? `(${item.unitLabel})` : ''} ·
                      Uploader: {item.contributorName}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                        {item.allowDownload ? (
                          <Download className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3 w-3 text-amber-500" aria-hidden="true" />
                        )}
                        <span>
                          Download: {item.allowDownload ? 'Yes' : 'No (Preview Only)'}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                        {item.showIdentity ? (
                          <UserCheck className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                        ) : (
                          <EyeOff className="h-3 w-3 text-amber-500" aria-hidden="true" />
                        )}
                        <span>
                          Identity: {item.showIdentity ? 'Public' : 'Anonymous Publicly'}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`/api/resources/${item.id}/file?mode=preview`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Inspect File</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => openPermEditor(item)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Permissions</span>
                    </button>

                    {item.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() =>
                          handleModerate(
                            item.id,
                            'approve',
                            '',
                            permTargetId === item.id
                              ? {
                                  allowDownload: permAllowDownload,
                                  showIdentity: permShowIdentity,
                                  overrideReason: permReason,
                                }
                              : undefined,
                          )
                        }
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white transition-all hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                    )}

                    {item.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => {
                          setRejectTargetId(rejectTargetId === item.id ? null : item.id);
                          setRejectNotes('');
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/10 px-3.5 text-xs font-medium text-red-700 hover:bg-red-500/20 dark:text-red-300"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleDeleteResource(item.id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 text-xs text-[var(--text-secondary)] hover:border-red-500 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                {permTargetId === item.id && (
                  <div className="mt-4 space-y-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent)]">
                      Staff Permission Policy Override (Uploader Requested: Download{' '}
                      {item.requestedAllowDownload !== false ? 'Yes' : 'No'}, Identity{' '}
                      {item.requestedShowIdentity !== false ? 'Yes' : 'No'})
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={permAllowDownload}
                          onChange={(e) => setPermAllowDownload(e.target.checked)}
                          className="h-4 w-4 accent-[var(--accent)]"
                        />
                        <span>Allow Student Downloads</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={permShowIdentity}
                          onChange={(e) => setPermShowIdentity(e.target.checked)}
                          className="h-4 w-4 accent-[var(--accent)]"
                        />
                        <span>Show Contributor Identity Publicly</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={permReason}
                      onChange={(e) => setPermReason(e.target.value)}
                      placeholder="Optional note explaining why permissions were adjusted..."
                      className="liquid-input h-9 w-full px-3 text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() =>
                          handleModerate(
                            item.id,
                            item.status === 'rejected' ? 'approve' : item.status === 'approved' ? 'approve' : 'approve',
                            item.moderationNotes ?? '',
                            {
                              allowDownload: permAllowDownload,
                              showIdentity: permShowIdentity,
                              overrideReason: permReason,
                            },
                          )
                        }
                        className="inline-flex h-9 items-center rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-4 text-xs font-semibold uppercase text-[var(--accent-foreground)]"
                      >
                        {item.status === 'approved'
                          ? 'Save Permission Changes'
                          : 'Approve with Selected Permissions'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermTargetId(null)}
                        className="inline-flex h-9 items-center rounded-full border border-[var(--glass-stroke)] px-3.5 text-xs"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                )}

                {rejectTargetId === item.id && (
                  <div className="mt-4 space-y-3 border-t border-[var(--glass-stroke)] pt-4">
                    <label className="block text-xs font-medium text-[var(--text-primary)]">
                      Rejection Feedback (sent directly to student uploader)
                    </label>
                    <textarea
                      rows={2}
                      value={rejectNotes}
                      onChange={(e) => setRejectNotes(e.target.value)}
                      placeholder="Explain why this upload cannot be approved (e.g., unreadable scan, wrong subject/semester)..."
                      className="liquid-input w-full p-2.5 text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id || rejectNotes.trim().length < 8}
                        onClick={() => handleModerate(item.id, 'reject', rejectNotes)}
                        className="inline-flex h-9 items-center rounded-full bg-red-600 px-4 text-xs font-semibold uppercase text-white disabled:opacity-50"
                      >
                        Confirm Rejection
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectTargetId(null)}
                        className="inline-flex h-9 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {/* Reports View */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          {reports.length === 0 ? (
            <div className="liquid-card p-10 text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                <Flag className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="mt-3 font-serif text-2xl font-medium text-[var(--text-primary)]">
                No user reports submitted
              </p>
            </div>
          ) : (
            reports.map((report) => (
              <article
                key={report.id}
                className="liquid-card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center"
              >
                <div>
                  <span className="font-mono text-[10px] uppercase text-[var(--accent)]">
                    Status: {report.status} · Reported by {report.reporterName}
                  </span>
                  <h2 className="mt-1 font-serif text-xl font-medium text-[var(--text-primary)]">
                    {report.resourceTitle}
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">
                    Reason: {report.reason}
                  </p>
                  {report.details && (
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">{report.details}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/resources/${report.resourceId}`}
                    className="inline-flex h-9 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 text-xs font-medium hover:border-[var(--accent)]"
                  >
                    View Resource
                  </Link>
                  {report.status === 'open' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === report.id}
                        onClick={() => handleResolveReport(report.id, 'resolve')}
                        className="inline-flex h-9 items-center rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === report.id}
                        onClick={() => handleResolveReport(report.id, 'dismiss')}
                        className="inline-flex h-9 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 text-xs"
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
}
