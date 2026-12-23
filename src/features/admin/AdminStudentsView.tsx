'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Ban,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Loader2,
  MessageSquare,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { IdentityBadge } from '@/components/ui/IdentityBadge';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { deduplicateBranches } from '@/lib/branch-utils';
import { cn } from '@/lib/utils';
import type {
  AdminStudentDetailData,
  AdminStudentListItem,
  UserDeletionImpact,
} from '@/types/admin';
import type { BranchOption, SemesterOption, UserRole } from '@/types/auth';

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
    return iso;
  }
}

type SuspensionDurationPreset = 'indefinite' | '24h' | '7d' | '30d' | 'custom';

export function AdminStudentsView({
  initialStudents,
  branches,
  semesters,
  currentAdminId,
  currentAdminRole,
}: {
  initialStudents: AdminStudentListItem[];
  branches: BranchOption[];
  semesters: SemesterOption[];
  currentAdminId: string;
  currentAdminRole: UserRole;
}) {
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const [prevInitial, setPrevInitial] = useState<AdminStudentListItem[]>(initialStudents);
  const [students, setStudents] = useState<AdminStudentListItem[]>(initialStudents);
  if (initialStudents !== prevInitial) {
    setPrevInitial(initialStudents);
    setStudents(initialStudents);
  }

  const [q, setQ] = useState('');
  const [branchId, setBranchId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended' | 'unverified'>('all');

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<AdminStudentDetailData | null>(null);

  const [confirmTarget, setConfirmTarget] = useState<AdminStudentListItem | null>(null);
  const [actionType, setActionType] = useState<'suspend' | 'restore'>('suspend');
  const [actionReason, setActionReason] = useState('');
  const [durationPreset, setDurationPreset] = useState<SuspensionDurationPreset>('indefinite');
  const [customUntil, setCustomUntil] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | string | null>(null);

  // Permanent deletion modal state
  const [deleteTarget, setDeleteTarget] = useState<AdminStudentListItem | null>(null);
  const [deleteTargetEmail, setDeleteTargetEmail] = useState<string | null>(null);
  const [deleteImpact, setDeleteImpact] = useState<UserDeletionImpact | null>(null);
  const [deleteImpactLoading, setDeleteImpactLoading] = useState(false);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteAckPermanent, setDeleteAckPermanent] = useState(false);
  const [deleteAckPrivileged, setDeleteAckPrivileged] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const canDeleteAccount = (target: AdminStudentListItem): boolean => {
    if (target.id === currentAdminId) return false;
    if (target.role === 'admin' || target.role === 'super_admin') {
      return currentAdminRole === 'super_admin';
    }
    return currentAdminRole === 'admin' || currentAdminRole === 'super_admin';
  };

  const openDeleteModal = async (student: AdminStudentListItem) => {
    setDeleteTarget(student);
    setDeleteTargetEmail(student.email);
    setDeleteImpact(null);
    setDeleteImpactLoading(true);
    setDeleteConfirmEmail('');
    setDeleteReason('');
    setDeleteAckPermanent(false);
    setDeleteAckPrivileged(false);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/admin/students/${encodeURIComponent(student.id)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = (await res.json()) as AdminStudentDetailData;
        setDeleteTargetEmail(json.email ?? student.email ?? null);
        setDeleteImpact(json.deletionImpact ?? null);
      } else {
        setDeleteError('Could not load account dependency summary. Review carefully before continuing.');
      }
    } catch {
      setDeleteError('Network issue while loading dependency summary.');
    } finally {
      setDeleteImpactLoading(false);
    }
  };

  const executePermanentDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    setDeleteBusy(true);
    try {
      const res = await fetch(`/api/admin/students/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmEmail: deleteConfirmEmail.trim(),
          reason: deleteReason.trim(),
          confirmPermanent: deleteAckPermanent,
          confirmPrivilegedAccount: deleteAckPrivileged,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        const errMsg = data.error || `Deletion failed (HTTP ${res.status}).`;
        setDeleteError(errMsg);
        setToast({ type: 'err', text: errMsg });
        return;
      }

      const deletedId = deleteTarget.id;
      setStudents((prev) => prev.filter((item) => item.id !== deletedId));
      if (selectedDetail?.student.id === deletedId) {
        setDetailOpen(false);
        setSelectedDetail(null);
      }
      setDeleteTarget(null);
      setToast({
        type: 'ok',
        text: data.message || 'User account permanently deleted.',
      });
      router.refresh();
    } catch {
      const errMsg = 'Network error while permanently deleting account.';
      setDeleteError(errMsg);
      setToast({ type: 'err', text: errMsg });
    } finally {
      setDeleteBusy(false);
    }
  };

  const uniqueBranches = useMemo(() => deduplicateBranches(branches), [branches]);
  const branchFilterMap = useMemo(
    () => new Map(uniqueBranches.map((b) => [b.key, b])),
    [uniqueBranches]
  );

  const filtered = useMemo(() => {
    const search = q.trim().toLowerCase();
    const selectedGroup = branchId ? branchFilterMap.get(branchId) : null;
    const allowedIds = selectedGroup ? new Set(selectedGroup.branchIds) : null;
    return students.filter((s) => {
      if (allowedIds && !allowedIds.has(s.branchId)) return false;
      if (semesterId && String(s.semesterId) !== semesterId) return false;
      if (statusFilter === 'active' && (s.isSuspended || !s.emailVerified)) return false;
      if (statusFilter === 'suspended' && !s.isSuspended) return false;
      if (statusFilter === 'unverified' && s.emailVerified) return false;
      if (search) {
        const matchesName = s.fullName.toLowerCase().includes(search);
        const matchesEmail = Boolean(s.email?.toLowerCase().includes(search));
        const matchesId = s.id.toLowerCase().includes(search);
        const matchesBranch = s.branchName.toLowerCase().includes(search);
        const matchesEnroll = Boolean(s.enrollmentNumber?.toLowerCase().includes(search));
        if (!matchesName && !matchesEmail && !matchesId && !matchesBranch && !matchesEnroll) {
          return false;
        }
      }
      return true;
    });
  }, [branchFilterMap, branchId, q, semesterId, statusFilter, students]);

  const exportUrl = useMemo(() => {
    const params = new URLSearchParams({ export: 'csv' });
    if (q.trim()) params.set('q', q.trim());
    const selectedGroup = branchId ? branchFilterMap.get(branchId) : null;
    if (selectedGroup) {
      params.set('branchIds', selectedGroup.branchIds.join(','));
    }
    if (semesterId) params.set('semesterId', semesterId);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    return `/api/admin/students?${params.toString()}`;
  }, [branchFilterMap, branchId, q, semesterId, statusFilter]);

  const openDetail = async (userId: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setSelectedDetail(null);
    try {
      const res = await fetch(`/api/admin/students/${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as AdminStudentDetailData & {
        error?: string;
      };
      if (!res.ok) {
        setToast({ type: 'err', text: json.error || 'Could not load student details.' });
        setDetailOpen(false);
        return;
      }
      setSelectedDetail(json);
    } catch {
      setToast({ type: 'err', text: 'Network error while loading student details.' });
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const executeModeration = async () => {
    if (!confirmTarget) return;
    setModalError(null);

    let customIso: string | null = null;
    if (actionType === 'suspend' && durationPreset === 'custom') {
      if (!customUntil) {
        const msg = 'Select a valid custom suspension expiry date and time.';
        setModalError(msg);
        setToast(msg);
        return;
      }
      const parsedTs = Date.parse(customUntil);
      if (!Number.isFinite(parsedTs) || parsedTs <= Date.now() + 60 * 1000) {
        const msg = 'Custom suspension expiry must be in the future.';
        setModalError(msg);
        setToast(msg);
        return;
      }
      customIso = new Date(parsedTs).toISOString();
    }

    setActionBusy(true);
    setToast(null);
    try {
      const res = await fetch(`/api/admin/students/${encodeURIComponent(confirmTarget.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: actionType,
          reason: actionReason,
          durationPreset: actionType === 'suspend' ? durationPreset : 'indefinite',
          suspendedUntil: customIso,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        isSuspended?: boolean;
        suspendedUntil?: string | null;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        const errMsg = json.error || 'Could not update account status.';
        setModalError(errMsg);
        setToast(errMsg);
        return;
      }

      const nextSuspended = Boolean(json.isSuspended);
      const nextUntil = nextSuspended ? (json.suspendedUntil ?? null) : null;

      setStudents((prev) =>
        prev.map((item) =>
          item.id === confirmTarget.id
            ? {
                ...item,
                isSuspended: nextSuspended,
                suspensionReason: nextSuspended ? actionReason : null,
                suspendedUntil: nextUntil,
              }
            : item,
        ),
      );
      if (selectedDetail?.student.id === confirmTarget.id) {
        setSelectedDetail((prev) =>
          prev
            ? {
                ...prev,
                student: {
                  ...prev.student,
                  isSuspended: nextSuspended,
                  suspensionReason: nextSuspended ? actionReason : null,
                  suspendedUntil: nextUntil,
                },
              }
            : prev,
        );
      }
      setToast(json.message || 'Account updated.');
      setConfirmTarget(null);
      setActionReason('');
      setDurationPreset('indefinite');
      setCustomUntil('');
      router.refresh();
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="liquid-card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:p-8">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent)]">
            Student Management
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-medium text-[var(--text-primary)]">
            Accounts, Moderation &amp; Directory
          </h1>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
            Inspect registered engineering students, review uploads and public community threads,
            and enforce account suspensions with mandatory audit reasons. Passwords and auth tokens
            are never exposed.
          </p>
        </div>

        <a
          href={exportUrl}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-semibold tracking-wider uppercase text-[var(--text-primary)] hover:border-[var(--accent)]"
        >
          <Download className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
          <span>Export Aggregate CSV</span>
        </a>
      </div>

      {toast && (
        <div
          role="status"
          className={cn(
            'flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-medium',
            typeof toast === 'object' && toast.type === 'err'
              ? 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300'
              : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]',
          )}
        >
          <span>{typeof toast === 'string' ? toast : toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notification">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="liquid-panel grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name, email, user ID, branch..."
            aria-label="Search students"
            className="liquid-input h-10 pr-3 pl-10 text-xs"
          />
        </div>

        <select
          value={branchId}
          aria-label="Filter branch"
          onChange={(e) => setBranchId(e.target.value)}
          className="liquid-input h-10 px-3 text-xs"
        >
          <option value="">All Branches</option>
          {uniqueBranches.map((b) => (
            <option key={b.key} value={b.key}>
              {b.name}
            </option>
          ))}
        </select>

        <select
          value={semesterId}
          aria-label="Filter semester"
          onChange={(e) => setSemesterId(e.target.value)}
          className="liquid-input h-10 px-3 text-xs"
        >
          <option value="">All Semesters</option>
          {semesters.map((s) => (
            <option key={s.id} value={String(s.id)}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          aria-label="Filter account status"
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | 'active' | 'suspended' | 'unverified')
          }
          className="liquid-input h-10 px-3 text-xs"
        >
          <option value="all">All Statuses ({students.length})</option>
          <option value="active">Active &amp; Verified</option>
          <option value="suspended">Suspended</option>
          <option value="unverified">Email Unverified</option>
        </select>
      </div>

      {/* Table */}
      <div className="liquid-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--glass-stroke)] px-6 py-4 text-xs text-[var(--text-secondary)]">
          <span>
            Showing <strong className="text-[var(--text-primary)]">{filtered.length}</strong>{' '}
            accounts
          </span>
        </div>

        {filtered.length > 0 ? (
          <>
            {/* Mobile Card List */}
            <div className="divide-y divide-[var(--glass-stroke)] md:hidden">
              {filtered.map((student) => (
                <div key={student.id} className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <UserAvatar
                      name={student.fullName}
                      avatarUrl={student.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="inline-flex max-w-full items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                        <span className="truncate">{student.fullName}</span>
                        <IdentityBadge
                          isSuperAdmin={student.role === 'super_admin' && !student.isSuspended}
                          isCollegeRep={Boolean(student.isCollegeRep && !student.isSuspended)}
                          size="xs"
                        />
                      </p>
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        {student.branchName} · {student.semesterLabel}
                      </p>
                      {student.email && (
                        <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                          {student.email}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-[var(--accent)]">
                      {student.role.replace('_', ' ')}
                    </span>
                    <span className="text-[var(--text-secondary)]">
                      {student.approvedCount}/{student.uploadedCount} files ·{' '}
                      {student.discussionCount + student.replyCount} posts
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void openDetail(student.id)}
                      className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 text-xs font-medium text-[var(--text-primary)]"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Inspect
                    </button>
                    {student.role !== 'super_admin' && student.id !== currentAdminId && (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmTarget(student);
                          setActionType(student.isSuspended ? 'restore' : 'suspend');
                          setActionReason('');
                          setDurationPreset('indefinite');
                          setCustomUntil('');
                        }}
                        className={cn(
                          'inline-flex h-9 items-center gap-1 rounded-full border px-3.5 text-xs font-medium',
                          student.isSuspended
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
                        )}
                      >
                        {student.isSuspended ? 'Restore' : 'Suspend'}
                      </button>
                    )}
                    {canDeleteAccount(student) && (
                      <button
                        type="button"
                        onClick={() => void openDeleteModal(student)}
                        className="inline-flex h-9 items-center gap-1 rounded-full border border-red-600/40 bg-red-600/12 px-3.5 text-xs font-semibold text-red-700 dark:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  <th className="px-5 py-3">Account</th>
                  <th className="px-4 py-3">Academic Scope</th>
                  <th className="px-4 py-3">Enrollment</th>
                  <th className="px-4 py-3">Activity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-stroke)]">
                {filtered.map((student) => (
                  <tr key={student.id} className="hover:bg-[var(--glass-surface-subtle)]">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          name={student.fullName}
                          avatarUrl={student.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="inline-flex max-w-full items-center gap-1.5 truncate font-semibold text-[var(--text-primary)]">
                            <span className="truncate">{student.fullName}</span>
                            <IdentityBadge
                              isSuperAdmin={student.role === 'super_admin' && !student.isSuspended}
                              isCollegeRep={Boolean(student.isCollegeRep && !student.isSuspended)}
                              size="xs"
                            />
                          </p>
                          <p className="font-mono text-[10px] uppercase text-[var(--accent)]">
                            {student.role.replace('_', ' ')}
                            {student.isCollegeRep ? ' · Rep' : ''}
                          </p>
                          {student.email && (
                            <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                              {student.email}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                      <p className="font-medium text-[var(--text-primary)]">{student.branchName}</p>
                      <p className="text-[11px]">{student.semesterLabel}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-[var(--text-secondary)]">
                      {student.enrollmentNumber ?? '—'}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-[var(--text-secondary)]">
                      <span>{student.approvedCount}/{student.uploadedCount} files</span>
                      <span className="ml-2">· {student.discussionCount + student.replyCount} posts</span>
                    </td>
                    <td className="px-4 py-3.5">
                      {student.isSuspended ? (
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/35 bg-red-500/12 px-2.5 py-0.5 font-mono text-[10px] text-red-700 dark:text-red-300">
                            <Ban className="h-3 w-3" aria-hidden="true" />
                            Suspended
                          </span>
                          <p className="font-mono text-[10px] text-[var(--text-muted)]">
                            {student.suspendedUntil
                              ? `Until ${formatDate(student.suspendedUntil)}`
                              : 'Indefinite'}
                          </p>
                        </div>
                      ) : student.emailVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 font-mono text-[10px] text-amber-700 dark:text-amber-300">
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          Pending Email
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-[var(--text-muted)]">
                      {formatDate(student.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openDetail(student.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                        >
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          <span>Inspect</span>
                        </button>
                        {student.role !== 'super_admin' && student.id !== currentAdminId && (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmTarget(student);
                              setActionType(student.isSuspended ? 'restore' : 'suspend');
                              setActionReason('');
                              setDurationPreset('indefinite');
                              setCustomUntil('');
                            }}
                            className={cn(
                              'inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[11px] font-medium',
                              student.isSuspended
                                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
                            )}
                          >
                            {student.isSuspended ? (
                              <>
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>Restore</span>
                              </>
                            ) : (
                              <>
                                <Ban className="h-3 w-3" aria-hidden="true" />
                                <span>Suspend</span>
                              </>
                            )}
                          </button>
                        )}
                        {canDeleteAccount(student) && (
                          <button
                            type="button"
                            onClick={() => void openDeleteModal(student)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-red-600/40 bg-red-600/12 px-3 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-600 hover:text-white dark:text-red-300"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>Delete User Permanently</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="p-10 text-center text-xs text-[var(--text-secondary)]">
            No matching student records found.
          </div>
        )}
      </div>

      {/* Inspect Student Modal */}
      <AnimatePresence>
        {detailOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              aria-hidden="true"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
              onClick={() => setDetailOpen(false)}
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Student inspection panel"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              className="liquid-panel-strong relative z-10 max-h-[88vh] w-full max-w-3xl overflow-y-auto p-6 sm:p-8"
            >
              <div className="flex items-start justify-between gap-4 border-b border-[var(--glass-stroke)] pb-4">
                <h2 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                  Student Inspection &amp; Activity History
                </h2>
                <button
                  type="button"
                  onClick={() => setDetailOpen(false)}
                  aria-label="Close inspection panel"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--glass-stroke)] text-[var(--text-secondary)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {detailLoading ? (
                <div className="flex items-center justify-center py-12 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--accent)]" />
                  Loading student record...
                </div>
              ) : selectedDetail ? (
                <div className="mt-5 space-y-6 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
                    <div className="flex items-center gap-3.5">
                      <UserAvatar
                        name={selectedDetail.student.fullName}
                        avatarUrl={selectedDetail.student.avatarUrl}
                        size="lg"
                      />
                      <div>
                        <p className="inline-flex items-center gap-1.5 font-serif text-xl font-medium text-[var(--text-primary)]">
                          <span>{selectedDetail.student.fullName}</span>
                          <IdentityBadge
                            isSuperAdmin={
                              selectedDetail.student.role === 'super_admin' &&
                              !selectedDetail.student.isSuspended
                            }
                            size="sm"
                            showLabel
                          />
                        </p>
                        <p className="text-[var(--text-secondary)]">
                          {selectedDetail.student.collegeShortName} ·{' '}
                          {selectedDetail.student.branchName} ·{' '}
                          {selectedDetail.student.semesterLabel}
                        </p>
                        {selectedDetail.email && (
                          <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                            {selectedDetail.email}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href={`/contributors/${selectedDetail.student.id}`}
                        className="text-xs font-semibold text-[var(--accent)] hover:underline"
                      >
                        Public Contributor Page →
                      </Link>
                      {canDeleteAccount(selectedDetail.student) && (
                        <button
                          type="button"
                          onClick={() => void openDeleteModal(selectedDetail.student)}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-red-600/40 bg-red-600/12 px-3 text-[11px] font-semibold text-red-700 hover:bg-red-600 hover:text-white dark:text-red-300"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Delete Permanently</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {selectedDetail.student.isSuspended && (
                    <div className="space-y-1 rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-red-700 dark:text-red-300">
                      <p>
                        <strong>Suspended Reason:</strong>{' '}
                        {selectedDetail.student.suspensionReason || 'Suspended by administration'}
                      </p>
                      <p className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          <strong>Duration / Expiry:</strong>{' '}
                          {selectedDetail.student.suspendedUntil
                            ? formatDateTime(selectedDetail.student.suspendedUntil)
                            : 'Indefinite (manual admin restore required)'}
                        </span>
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-[var(--glass-stroke)] p-4">
                      <h3 className="mb-3 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                        <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        <span>Uploaded Resources ({selectedDetail.resources.length})</span>
                      </h3>
                      {selectedDetail.resources.length > 0 ? (
                        <ul className="space-y-2">
                          {selectedDetail.resources.slice(0, 8).map((r) => (
                            <li key={r.id} className="flex items-center justify-between gap-2">
                              <Link
                                href={`/resources/${r.id}`}
                                className="truncate text-[var(--text-primary)] hover:text-[var(--accent)]"
                              >
                                {r.title}
                              </Link>
                              <span className="shrink-0 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                                {r.status}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[var(--text-muted)]">No uploaded resources yet.</p>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[var(--glass-stroke)] p-4">
                      <h3 className="mb-3 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                        <MessageSquare className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        <span>Public Discussions ({selectedDetail.discussions.length})</span>
                      </h3>
                      {selectedDetail.discussions.length > 0 ? (
                        <ul className="space-y-2">
                          {selectedDetail.discussions.slice(0, 8).map((d) => (
                            <li key={d.id} className="flex items-center justify-between gap-2">
                              <Link
                                href={`/community/${d.id}`}
                                className="truncate text-[var(--text-primary)] hover:text-[var(--accent)]"
                              >
                                {d.title}
                              </Link>
                              <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                                {d.replyCount} replies
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[var(--text-muted)]">No public community threads yet.</p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--glass-stroke)] p-4">
                    <h3 className="mb-2.5 font-semibold text-[var(--text-primary)]">
                      Moderation Audit Trail ({selectedDetail.moderationHistory.length})
                    </h3>
                    {selectedDetail.moderationHistory.length > 0 ? (
                      <ul className="space-y-2">
                        {selectedDetail.moderationHistory.map((log) => (
                          <li
                            key={log.id}
                            className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--glass-stroke)] pb-2 last:border-b-0"
                          >
                            <div>
                              <span className="font-mono font-semibold text-[var(--accent)]">
                                {log.action}
                              </span>
                              {log.reason && (
                                <span className="ml-2 text-[var(--text-secondary)]">
                                  — {log.reason}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[10px] text-[var(--text-muted)]">
                              {formatDate(log.createdAt)} by {log.actorName}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[var(--text-muted)]">No moderation history recorded.</p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
                  Unable to load student details.
                </p>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AdminConfirmModal
        open={Boolean(confirmTarget)}
        title={actionType === 'suspend' ? 'Suspend Student Account?' : 'Restore Student Account?'}
        description={
          actionType === 'suspend'
            ? `Suspending ${confirmTarget?.fullName} immediately revokes platform posting and dashboard access until the scheduled expiry or manual restore.`
            : `Restoring ${confirmTarget?.fullName} re-enables full branch dashboard access.`
        }
        confirmLabel={actionType === 'suspend' ? 'Confirm Suspension' : 'Confirm Restore'}
        destructive={actionType === 'suspend'}
        busy={actionBusy}
        reasonRequired
        reasonValue={actionReason}
        onReasonChange={setActionReason}
        errorMessage={modalError}
        extraContent={
          actionType === 'suspend' ? (
            <div className="space-y-2.5 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-xs">
              <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                Suspension Duration
              </label>
              <select
                value={durationPreset}
                aria-label="Suspension duration preset"
                onChange={(e) =>
                  setDurationPreset(e.target.value as SuspensionDurationPreset)
                }
                className="liquid-input px-3 py-2 text-xs"
              >
                <option value="indefinite">Indefinite (Manual Restore Required)</option>
                <option value="24h">24 Hours (Auto-Expires)</option>
                <option value="7d">7 Days (Auto-Expires)</option>
                <option value="30d">30 Days (Auto-Expires)</option>
                <option value="custom">Custom Expiry Date &amp; Time</option>
              </select>

              {durationPreset === 'custom' && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-primary)]">
                    Suspend Until *
                  </label>
                  <input
                    type="datetime-local"
                    value={customUntil}
                    onChange={(e) => setCustomUntil(e.target.value)}
                    className="liquid-input px-3 py-2 text-xs"
                  />
                </div>
              )}
            </div>
          ) : null
        }
        onCancel={() => {
          if (!actionBusy) {
            setConfirmTarget(null);
            setModalError(null);
            setDurationPreset('indefinite');
            setCustomUntil('');
          }
        }}
        onConfirm={() => void executeModeration()}
      />

      {/* Global Permanent User Deletion Confirmation Modal */}
      <AnimatePresence>
        {deleteTarget && (() => {
          const isPrivileged =
            deleteTarget.role === 'admin' || deleteTarget.role === 'super_admin';
          const emailMatches = Boolean(
            deleteTargetEmail &&
              deleteConfirmEmail.trim().toLowerCase() ===
                deleteTargetEmail.trim().toLowerCase(),
          );
          const readyToDelete =
            !deleteBusy &&
            emailMatches &&
            deleteReason.trim().length >= 5 &&
            deleteAckPermanent &&
            (!isPrivileged || deleteAckPrivileged);

          return (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
              <motion.div
                aria-hidden="true"
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => !deleteBusy && setDeleteTarget(null)}
                className="fixed inset-0 bg-slate-950/55 backdrop-blur-sm"
              />
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby="permanent-delete-title"
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                className="liquid-panel-strong relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-600/40 bg-red-600/15 text-red-600 dark:text-red-400">
                      <Trash2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h3
                        id="permanent-delete-title"
                        className="font-serif text-xl font-medium text-[var(--text-primary)]"
                      >
                        Delete User Permanently?
                      </h3>
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
                        Irreversible Platform-Wide Operation
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={deleteBusy}
                    onClick={() => setDeleteTarget(null)}
                    aria-label="Close permanent deletion dialog"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--glass-stroke)] text-[var(--text-secondary)]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-4 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-800 dark:text-red-200">
                  <strong>Warning:</strong> This permanently deletes the Supabase Auth login,
                  profile, private details, preferences, follows, notifications, SHREE AI history,
                  and personal files. This action <strong>cannot be undone</strong>.
                </div>

                {/* Account summary */}
                <dl className="mt-4 divide-y divide-[var(--glass-stroke)] rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-4 text-xs">
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-[var(--text-secondary)]">Name</dt>
                    <dd className="text-right font-semibold text-[var(--text-primary)]">
                      {deleteTarget.fullName}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-[var(--text-secondary)]">Registered Email</dt>
                    <dd className="break-all text-right font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                      {deleteTargetEmail ?? (deleteImpactLoading ? 'Loading...' : 'Unavailable')}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-[var(--text-secondary)]">Role</dt>
                    <dd className="font-mono text-[11px] uppercase text-[var(--accent)]">
                      {deleteTarget.role.replace('_', ' ')}
                      {deleteTarget.isCollegeRep ? ' · College Rep' : ''}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-[var(--text-secondary)]">College</dt>
                    <dd className="text-right text-[var(--text-primary)]">
                      {deleteTarget.collegeShortName}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-[var(--text-secondary)]">Branch</dt>
                    <dd className="text-right text-[var(--text-primary)]">
                      {deleteTarget.branchName}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-[var(--text-secondary)]">Account Created</dt>
                    <dd className="font-mono text-[11px] text-[var(--text-primary)]">
                      {formatDateTime(deleteTarget.createdAt)}
                    </dd>
                  </div>
                </dl>

                {/* Retention Policy Impact */}
                <div className="mt-3 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3.5 text-[11px] text-[var(--text-secondary)]">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    Data Retention Summary
                  </p>
                  {deleteImpactLoading ? (
                    <p className="mt-1.5 inline-flex items-center gap-1.5">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Calculating account dependencies...
                    </p>
                  ) : deleteImpact ? (
                    <ul className="mt-2 space-y-1">
                      <li>
                        • <strong>{deleteImpact.approvedResourcesToPreserve}</strong> approved shared
                        resource(s) will be <strong>preserved anonymously</strong> (files &amp;
                        counts retained).
                      </li>
                      <li>
                        • <strong>{deleteImpact.unapprovedResourcesToDelete}</strong> unapproved
                        upload(s) will be <strong>permanently deleted</strong> with unreferenced
                        files.
                      </li>
                      <li>
                        • <strong>{deleteImpact.discussionsToDelete}</strong> thread(s),{' '}
                        <strong>{deleteImpact.commentsToDelete}</strong> comment(s),{' '}
                        <strong>{deleteImpact.ownedTeamsToDelete}</strong> owned team(s),{' '}
                        <strong>{deleteImpact.ownedProjectsToDelete}</strong> project(s), and{' '}
                        <strong>{deleteImpact.shreeConversationsToDelete}</strong> SHREE AI
                        conversation(s) will be removed.
                      </li>
                      {deleteImpact.isActiveCollegeRep && (
                        <li className="font-semibold text-amber-700 dark:text-amber-300">
                          • Active College Representative assignment will be permanently revoked.
                        </li>
                      )}
                    </ul>
                  ) : (
                    <p className="mt-1.5">Dependency counts unavailable; server will verify safely.</p>
                  )}
                </div>

                {deleteError && (
                  <div
                    role="alert"
                    className="mt-3 rounded-xl border border-red-500/40 bg-red-500/12 px-3 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
                  >
                    {deleteError}
                  </div>
                )}

                <div className="mt-4 space-y-3 text-xs">
                  <div>
                    <label
                      htmlFor="confirm-delete-email"
                      className="mb-1 block font-semibold text-[var(--text-primary)]"
                    >
                      Type the user&apos;s exact email to confirm *
                    </label>
                    <input
                      id="confirm-delete-email"
                      type="email"
                      autoComplete="off"
                      value={deleteConfirmEmail}
                      onChange={(e) => setDeleteConfirmEmail(e.target.value)}
                      placeholder={deleteTargetEmail ?? 'user@example.com'}
                      className="liquid-input px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="confirm-delete-reason"
                      className="mb-1 block font-semibold text-[var(--text-primary)]"
                    >
                      Audit Reason (stored without user PII) *
                    </label>
                    <textarea
                      id="confirm-delete-reason"
                      rows={2}
                      value={deleteReason}
                      onChange={(e) => setDeleteReason(e.target.value)}
                      placeholder="e.g. User deletion request, duplicate QA account, policy violation..."
                      className="liquid-input p-2.5 text-xs"
                    />
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={deleteAckPermanent}
                      onChange={(e) => setDeleteAckPermanent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-red-600"
                    />
                    <span>
                      I understand this permanently deletes the account and cannot be undone.
                    </span>
                  </label>

                  {isPrivileged && (
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-amber-800 dark:text-amber-200">
                      <input
                        type="checkbox"
                        checked={deleteAckPrivileged}
                        onChange={(e) => setDeleteAckPrivileged(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-red-600"
                      />
                      <span>
                        <strong>Privileged account confirmation:</strong> I am a Super Admin
                        explicitly authorizing permanent removal of this{' '}
                        {deleteTarget.role.replace('_', ' ')} account.
                      </span>
                    </label>
                  )}
                </div>

                <div className="mt-6 flex items-center justify-end gap-2 border-t border-[var(--glass-stroke)] pt-4">
                  <LiquidButton
                    variant="secondary"
                    size="sm"
                    disabled={deleteBusy}
                    onClick={() => setDeleteTarget(null)}
                    className="rounded-full"
                  >
                    Cancel
                  </LiquidButton>
                  <LiquidButton
                    variant="destructive"
                    size="sm"
                    loading={deleteBusy}
                    disabled={!readyToDelete}
                    onClick={() => void executePermanentDelete()}
                    className="rounded-full"
                  >
                    {deleteBusy ? 'Deleting Permanently...' : 'Confirm Permanent Deletion'}
                  </LiquidButton>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
