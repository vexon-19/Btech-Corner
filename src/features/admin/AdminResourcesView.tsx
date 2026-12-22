'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  CopyCheck,
  Download,
  ExternalLink,
  EyeOff,
  FileText,
  Flag,
  GitBranch,
  Globe2,
  Loader2,
  Lock,
  Search,
  SlidersHorizontal,
  ThumbsUp,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { deduplicateBranches } from '@/lib/branch-utils';
import { cn } from '@/lib/utils';
import type { AdminResourceListItem } from '@/types/admin';
import type { BranchOption } from '@/types/auth';
import type { ResourceModerationStatus } from '@/types/resources';

type ResourceTab = 'all' | 'pending' | 'approved' | 'rejected' | 'reported';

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

function StatusBadge({ status }: { status: ResourceModerationStatus }) {
  const styles =
    status === 'approved'
      ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
      : status === 'rejected'
        ? 'border-red-500/30 bg-red-500/12 text-red-700 dark:text-red-300'
        : 'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300';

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

export function AdminResourcesView({
  initialResources,
  branches,
}: {
  initialResources: AdminResourceListItem[];
  branches: BranchOption[];
}) {
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const [prevInitial, setPrevInitial] = useState<AdminResourceListItem[]>(initialResources);
  const [resources, setResources] = useState<AdminResourceListItem[]>(initialResources);
  if (initialResources !== prevInitial) {
    setPrevInitial(initialResources);
    setResources(initialResources);
  }

  const [activeTab, setActiveTab] = useState<ResourceTab>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'specific' | 'college_wide'>('all');
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);

  const [pendingAction, setPendingAction] = useState<{
    resource: AdminResourceListItem;
    action: 'approve' | 'reject' | 'remove' | 'update_permissions' | 'update_visibility';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [permAllowDownload, setPermAllowDownload] = useState(true);
  const [permShowIdentity, setPermShowIdentity] = useState(true);
  const [permOverrideReason, setPermOverrideReason] = useState('');
  const [permIsCollegeWide, setPermIsCollegeWide] = useState(false);
  const [cleanupStorage, setCleanupStorage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    let reported = 0;
    for (const r of resources) {
      if (r.status === 'pending_review') pending += 1;
      if (r.status === 'approved') approved += 1;
      if (r.status === 'rejected') rejected += 1;
      if (r.reportCount > 0) reported += 1;
    }
    return {
      all: resources.length,
      pending,
      approved,
      rejected,
      reported,
    };
  }, [resources]);

  const uniqueBranches = useMemo(() => deduplicateBranches(branches), [branches]);
  const branchFilterMap = useMemo(
    () => new Map(uniqueBranches.map((b) => [b.key, new Set(b.branchIds)])),
    [uniqueBranches]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const allowedBranchIds = branchFilter ? branchFilterMap.get(branchFilter) : null;
    return resources.filter((item) => {
      if (activeTab === 'pending' && item.status !== 'pending_review') return false;
      if (activeTab === 'approved' && item.status !== 'approved') return false;
      if (activeTab === 'rejected' && item.status !== 'rejected') return false;
      if (activeTab === 'reported' && item.reportCount === 0) return false;
      if (allowedBranchIds && !allowedBranchIds.has(item.branchId)) return false;
      if (visibilityFilter === 'specific' && item.isCollegeWide) return false;
      if (visibilityFilter === 'college_wide' && !item.isCollegeWide) return false;
      if (duplicatesOnly && item.duplicateGroupCount <= 1) return false;
      if (q) {
        const matches =
          item.title.toLowerCase().includes(q) ||
          item.subjectName.toLowerCase().includes(q) ||
          item.uploaderName.toLowerCase().includes(q) ||
          item.categoryName.toLowerCase().includes(q) ||
          item.branchName.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [activeTab, branchFilter, branchFilterMap, duplicatesOnly, resources, searchQuery, visibilityFilter]);

  const openModal = (
    resource: AdminResourceListItem,
    action: 'approve' | 'reject' | 'remove' | 'update_permissions' | 'update_visibility'
  ) => {
    setPendingAction({ resource, action });
    setModalError(null);
    setReason(
      action === 'approve'
        ? 'Verified academic accuracy and formatting.'
        : ''
    );
    setPermAllowDownload(resource.allowDownload);
    setPermShowIdentity(resource.showIdentity);
    setPermOverrideReason(resource.permissionsOverrideReason ?? '');
    setPermIsCollegeWide(resource.isCollegeWide);
    setCleanupStorage(false);
  };

  const executeAction = async () => {
    if (!pendingAction) return;
    setModalError(null);
    if (
      (pendingAction.action === 'reject' || pendingAction.action === 'remove') &&
      reason.trim().length < 4
    ) {
      const msg = 'Provide a moderation reason (at least 4 characters).';
      setModalError(msg);
      setToast({
        type: 'err',
        text: msg,
      });
      return;
    }

    if (pendingAction.action === 'update_permissions') {
      const permissionsChanged =
        permAllowDownload !== pendingAction.resource.allowDownload ||
        permShowIdentity !== pendingAction.resource.showIdentity;
      if (!permissionsChanged && !permOverrideReason.trim()) {
        const msg = 'Change a permission toggle or enter an override note first.';
        setModalError(msg);
        setToast({
          type: 'err',
          text: msg,
        });
        return;
      }
    }

    if (pendingAction.action === 'update_visibility') {
      if (permIsCollegeWide === pendingAction.resource.isCollegeWide) {
        const msg = permIsCollegeWide
          ? 'This resource is already shared across All Branches.'
          : 'This resource is already set to Specific Branch visibility.';
        setModalError(msg);
        setToast({ type: 'err', text: msg });
        return;
      }
    }

    setBusy(true);
    try {
      const includePermissions =
        pendingAction.action === 'approve' ||
        pendingAction.action === 'update_permissions';
      const includeVisibility = pendingAction.action === 'update_visibility';

      const res = await fetch(
        `/api/admin/resources/${encodeURIComponent(pendingAction.resource.id)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: pendingAction.action,
            reason: reason.trim(),
            cleanupStorageIfUnreferenced:
              pendingAction.action === 'remove' ? cleanupStorage : false,
            ...(includePermissions
              ? {
                  allowDownload: permAllowDownload,
                  showIdentity: permShowIdentity,
                  overrideReason: permOverrideReason.trim(),
                }
              : {}),
            ...(includeVisibility
              ? {
                  isCollegeWide: permIsCollegeWide,
                }
              : {}),
          }),
        }
      );
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        message?: string;
        status?: ResourceModerationStatus;
        resource?: {
          id: string;
          status: ResourceModerationStatus;
          moderationNotes: string | null;
          allowDownload: boolean;
          showIdentity: boolean;
          isCollegeWide?: boolean;
          permissionsOverriddenAt: string | null;
          permissionsOverrideReason: string | null;
          reviewedAt: string | null;
        };
      };
      if (!res.ok) {
        const errMsg = data.error || 'Resource moderation failed.';
        setModalError(errMsg);
        setToast({
          type: 'err',
          text: errMsg,
        });
        return;
      }

      if (pendingAction.action === 'remove') {
        setResources((prev) =>
          prev.filter((item) => item.id !== pendingAction.resource.id)
        );
      } else {
        const confirmed = data.resource;
        if (!confirmed?.status) {
          const errMsg = 'Server response did not confirm persisted database resource status.';
          setModalError(errMsg);
          setToast({ type: 'err', text: errMsg });
          return;
        }
        const nextStatus = confirmed.status;

        setResources((prev) =>
          prev.map((item) =>
            item.id === pendingAction.resource.id
              ? {
                  ...item,
                  status: nextStatus,
                  moderationNotes: confirmed.moderationNotes,
                  allowDownload: confirmed.allowDownload,
                  showIdentity: confirmed.showIdentity,
                  isCollegeWide:
                    typeof confirmed.isCollegeWide === 'boolean'
                      ? confirmed.isCollegeWide
                      : item.isCollegeWide,
                  permissionsOverriddenAt: confirmed.permissionsOverriddenAt,
                  permissionsOverrideReason: confirmed.permissionsOverrideReason,
                  reviewedAt: confirmed.reviewedAt,
                }
              : item
          )
        );
      }

      setModalError(null);
      setToast({
        type: 'ok',
        text: data.message || 'Resource moderation saved.',
      });
      setPendingAction(null);
      router.refresh();
    } catch {
      const errMsg = 'Network error while moderating resource.';
      setModalError(errMsg);
      setToast({
        type: 'err',
        text: errMsg,
      });
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: ResourceTab; label: string; count: number }[] = [
    { id: 'pending', label: 'Pending Approval', count: counts.pending },
    { id: 'all', label: 'All Resources', count: counts.all },
    { id: 'approved', label: 'Approved', count: counts.approved },
    { id: 'rejected', label: 'Rejected', count: counts.rejected },
    { id: 'reported', label: 'Reported', count: counts.reported },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
            Content Moderation
          </p>
          <h2 className="font-serif text-2xl font-normal text-[var(--text-primary)]">
            Resource Moderation & Duplicates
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

      {/* Status Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all',
                active
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-[var(--glass-glow)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              <span>{tab.label}</span>
              <span className="rounded-full bg-[var(--glass-surface-strong)] px-2 py-0.5 font-mono text-[10px]">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <section className="liquid-panel p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, subject, category, branch, or uploader..."
              className="liquid-input py-2 pl-9 pr-3 text-xs"
            />
          </div>

          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            aria-label="Filter by branch"
            className="liquid-input py-2 px-3 text-xs"
          >
            <option value="">All Branches</option>
            {uniqueBranches.map((branch) => (
              <option key={branch.key} value={branch.key}>
                {branch.name}
              </option>
            ))}
          </select>

          <select
            value={visibilityFilter}
            onChange={(e) =>
              setVisibilityFilter(e.target.value as 'all' | 'specific' | 'college_wide')
            }
            aria-label="Filter by branch visibility"
            className="liquid-input py-2 px-3 text-xs"
          >
            <option value="all">All Visibility</option>
            <option value="specific">Specific Branch</option>
            <option value="college_wide">All Branches (Shared)</option>
          </select>

          <button
            type="button"
            onClick={() => setDuplicatesOnly((v) => !v)}
            className={cn(
              'inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all',
              duplicatesOnly
                ? 'border-amber-500/40 bg-amber-500/14 text-amber-700 dark:text-amber-300'
                : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            )}
          >
            <CopyCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Duplicates Only</span>
          </button>
        </div>
      </section>

      {/* Resource List with Branch Visibility Column */}
      <div className="space-y-3">
        {filtered.length > 0 && (
          <div className="hidden grid-cols-[minmax(0,1fr)_190px_auto] items-center gap-4 px-5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)] lg:grid">
            <span>Resource &amp; Cohort</span>
            <span>Branch Visibility</span>
            <span>Actions</span>
          </div>
        )}
        {filtered.length === 0 ? (
          <div className="liquid-panel p-10 text-center text-xs text-[var(--text-secondary)]">
            No resources match the current filter criteria.
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className="liquid-panel grid grid-cols-1 gap-4 p-5 transition-shadow hover:shadow-[var(--glass-shadow-hover)] lg:grid-cols-[minmax(0,1fr)_190px_auto] lg:items-center"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={item.status} />
                  <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                    {item.categoryName}
                  </span>
                  {item.duplicateGroupCount > 1 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                      <CopyCheck className="h-3 w-3" aria-hidden="true" />
                      {item.duplicateGroupCount} matching SHA-256 uploads
                    </span>
                  )}
                  {item.reportCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-red-500/35 bg-red-500/12 px-2.5 py-0.5 text-[10px] font-semibold text-red-700 dark:text-red-300">
                      <Flag className="h-3 w-3" aria-hidden="true" />
                      {item.reportCount} {item.reportCount === 1 ? 'report' : 'reports'}
                    </span>
                  )}
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium',
                      item.allowDownload
                        ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    )}
                  >
                    {item.allowDownload ? (
                      <Download className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{item.allowDownload ? 'Download Allowed' : 'Preview Only'}</span>
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium',
                      item.showIdentity
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300'
                    )}
                  >
                    {item.showIdentity ? (
                      <UserCheck className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{item.showIdentity ? 'Identity Public' : 'Anonymous Publicly'}</span>
                  </span>
                  {(Boolean(item.permissionsOverriddenAt) ||
                    item.allowDownload !== item.requestedAllowDownload ||
                    item.showIdentity !== item.requestedShowIdentity) && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                      <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                      Admin Override
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-base font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </h3>
                  {item.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {item.description}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                  <span>
                    Subject:{' '}
                    <strong className="font-medium text-[var(--text-secondary)]">
                      {item.subjectName}
                    </strong>
                  </span>
                  <span>
                    Cohort: {item.collegeShortName} · {item.branchName} ·{' '}
                    {item.semesterLabel}
                  </span>
                  <span>
                    Uploaded by{' '}
                    <strong className="font-medium text-[var(--text-secondary)]">
                      {item.uploaderName}
                    </strong>{' '}
                    on {formatDate(item.createdAt)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Download className="h-3 w-3" aria-hidden="true" />
                    {item.downloadCount}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                    {item.helpfulCount}
                  </span>
                </div>

                {item.moderationNotes && (
                  <p className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Moderation note:
                    </span>{' '}
                    {item.moderationNotes}
                  </p>
                )}

                {(item.permissionsOverrideReason ||
                  item.allowDownload !== item.requestedAllowDownload ||
                  item.showIdentity !== item.requestedShowIdentity) && (
                  <p className="rounded-xl border border-amber-500/25 bg-amber-500/8 px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      Uploader preference:
                    </span>{' '}
                    Download {item.requestedAllowDownload ? 'Yes' : 'No'}, Identity{' '}
                    {item.requestedShowIdentity ? 'Public' : 'Anonymous'}
                    {item.permissionsOverrideReason
                      ? ` · Override note: ${item.permissionsOverrideReason}`
                      : ''}
                  </p>
                )}
              </div>

              {/* Branch Visibility Column */}
              <div className="flex flex-col items-start gap-2 border-t border-[var(--glass-stroke)] pt-3 lg:border-t-0 lg:border-l lg:pl-4 lg:pt-0">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] lg:hidden">
                  Branch Visibility
                </span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider',
                    item.isCollegeWide
                      ? 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                      : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]'
                  )}
                >
                  {item.isCollegeWide ? (
                    <Globe2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <GitBranch className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>{item.isCollegeWide ? 'All Branches' : 'Specific Branch'}</span>
                </span>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Assigned: <strong className="font-medium text-[var(--text-primary)]">{item.branchShortName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => openModal(item, 'update_visibility')}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)]"
                >
                  <Globe2 className="h-3 w-3" aria-hidden="true" />
                  <span>Edit Visibility</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 lg:max-w-[300px] lg:justify-end">
                <a
                  href={`/api/resources/${encodeURIComponent(item.id)}/file?mode=preview`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Preview File</span>
                </a>
                <Link
                  href={`/resources/${encodeURIComponent(item.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Detail</span>
                </Link>

                <button
                  type="button"
                  onClick={() => openModal(item, 'update_permissions')}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Permissions</span>
                </button>

                {item.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={() => openModal(item, 'approve')}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Approve</span>
                  </button>
                )}
                {item.status !== 'rejected' && (
                  <button
                    type="button"
                    onClick={() => openModal(item, 'reject')}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reject</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openModal(item, 'remove')}
                  className="inline-flex items-center gap-1 rounded-full border border-red-500/35 bg-red-500/12 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-500/20 dark:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Approve / Reject / Permission / Branch Visibility Confirmation */}
      <AdminConfirmModal
        open={Boolean(pendingAction && pendingAction.action !== 'remove')}
        title={
          pendingAction?.action === 'approve'
            ? `Approve "${pendingAction.resource.title}"?`
            : pendingAction?.action === 'update_permissions'
              ? `Permissions · "${pendingAction.resource.title}"`
              : pendingAction?.action === 'update_visibility'
                ? `Branch Visibility · "${pendingAction.resource.title}"`
                : `Reject "${pendingAction?.resource.title ?? ''}"?`
        }
        description={
          pendingAction?.action === 'approve'
            ? 'Approving publishes this resource to the verified academic library and notifies the uploader.'
            : pendingAction?.action === 'update_permissions'
              ? 'Adjust student download access or public contributor identity visibility. Uploader will be notified and changes are audit-logged.'
              : pendingAction?.action === 'update_visibility'
                ? 'Choose whether this resource is restricted to its assigned engineering branch or shared across all branches without re-uploading. Original uploader, branch metadata, approval status, and analytics are preserved.'
                : 'Rejecting hides this upload from public discovery and notifies the uploader with your reason.'
        }
        confirmLabel={
          pendingAction?.action === 'approve'
            ? 'Approve Resource'
            : pendingAction?.action === 'update_permissions'
              ? 'Save Permissions'
              : pendingAction?.action === 'update_visibility'
                ? 'Save Visibility'
                : 'Reject Resource'
        }
        destructive={pendingAction?.action === 'reject'}
        busy={busy}
        reasonRequired={pendingAction?.action === 'reject'}
        reasonValue={reason}
        onReasonChange={
          pendingAction?.action === 'update_permissions' ? undefined : setReason
        }
        errorMessage={modalError}
        extraContent={
          pendingAction?.action === 'update_visibility' ? (
            <div className="space-y-3 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--glass-stroke)] pb-2.5">
                <span className="text-[var(--text-secondary)]">
                  Assigned branch:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {pendingAction.resource.branchName}
                  </strong>
                </span>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  Current: {pendingAction.resource.isCollegeWide ? 'All Branches' : 'Specific Branch'}
                </span>
              </div>

              <label
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-all',
                  !permIsCollegeWide
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] hover:border-[var(--accent-border)]'
                )}
              >
                <input
                  type="radio"
                  name="branch-visibility"
                  checked={!permIsCollegeWide}
                  onChange={() => setPermIsCollegeWide(false)}
                  className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
                />
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">
                    Specific Branch
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Visible only to students in{' '}
                    <strong>{pendingAction.resource.branchName}</strong> (plus the uploader and staff).
                  </p>
                </div>
              </label>

              <label
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-all',
                  permIsCollegeWide
                    ? 'border-sky-500 bg-sky-500/12'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] hover:border-sky-500/40'
                )}
              >
                <input
                  type="radio"
                  name="branch-visibility"
                  checked={permIsCollegeWide}
                  onChange={() => setPermIsCollegeWide(true)}
                  className="mt-0.5 h-4 w-4 accent-sky-600"
                />
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">
                    All Branches (Share Across All Branches)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Visible to students from CSE, IT, ECE, Mechanical, Civil, and every other engineering branch.
                  </p>
                </div>
              </label>
            </div>
          ) : pendingAction &&
            (pendingAction.action === 'approve' ||
              pendingAction.action === 'update_permissions') ? (
            <div className="space-y-3 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3.5 text-xs">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                Download &amp; Identity Controls · Uploader requested: Download{' '}
                {pendingAction.resource.requestedAllowDownload ? 'Yes' : 'No'}, Identity{' '}
                {pendingAction.resource.requestedShowIdentity ? 'Public' : 'Hidden'}
              </p>

              <label className="flex cursor-pointer items-center gap-2.5 text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={permAllowDownload}
                  onChange={(e) => setPermAllowDownload(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span>Allow Student Downloads (uncheck for Preview-Only)</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={permShowIdentity}
                  onChange={(e) => setPermShowIdentity(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span>Show Contributor Name Publicly (uncheck for Anonymous)</span>
              </label>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                  Permission Override / Policy Note
                </label>
                <input
                  type="text"
                  value={permOverrideReason}
                  onChange={(e) => setPermOverrideReason(e.target.value)}
                  placeholder="Optional reason if overriding uploader preferences..."
                  className="liquid-input px-3 py-2 text-xs"
                />
              </div>
            </div>
          ) : null
        }
        onCancel={() => !busy && setPendingAction(null)}
        onConfirm={executeAction}
      />

      {/* Destructive Remove Modal with safe unreferenced storage option */}
      <AnimatePresence>
        {pendingAction?.action === 'remove' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              aria-hidden="true"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !busy && setPendingAction(null)}
              className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="remove-resource-title"
              initial={
                prefersReduced
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.95, y: 10 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              className="liquid-panel-strong relative z-10 w-full max-w-md p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-500/35 bg-red-500/12 text-red-600 dark:text-red-400">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3
                    id="remove-resource-title"
                    className="font-serif text-xl font-medium text-[var(--text-primary)]"
                  >
                    Remove Resource Permanently?
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPendingAction(null)}
                  aria-label="Close remove dialog"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--glass-stroke)] text-[var(--text-secondary)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                This deletes{' '}
                <strong className="text-[var(--text-primary)]">
                  {pendingAction.resource.title}
                </strong>{' '}
                from the database and logs the removal in the immutable admin
                audit trail.
              </p>

              {modalError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/12 px-3 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                    Removal Reason *
                  </label>
                  <textarea
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Document policy violation, copyright issue, or duplicate cleanup reason..."
                    className="liquid-input p-2.5 text-xs"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={cleanupStorage}
                    onChange={(e) => setCleanupStorage(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
                  />
                  <span>
                    Delete underlying Storage file only if no other resource
                    record references the exact path ({pendingAction.resource.filePath}).
                  </span>
                </label>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPendingAction(null)}
                  className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Cancel
                </button>
                <LiquidButton
                  type="button"
                  variant="destructive"
                  size="sm"
                  loading={busy}
                  onClick={executeAction}
                  className="rounded-full"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  <span>Delete Resource</span>
                </LiquidButton>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
