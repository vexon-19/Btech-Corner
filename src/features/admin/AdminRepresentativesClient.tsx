'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { IdentityBadge } from '@/components/ui/IdentityBadge';
import { VerifiedRepBadge } from '@/components/ui/VerifiedRepBadge';
import { deduplicateBranches } from '@/lib/branch-utils';
import {
  DEFAULT_REP_PERMISSIONS,
  normalizeRepPermissions,
  REP_PERMISSION_KEYS,
  REP_PERMISSION_LABELS,
  type RepPermissionsMap,
} from '@/lib/college-rep-permissions';
import { cn } from '@/lib/utils';

interface CandidateUser {
  id: string;
  fullName: string;
  username: string | null;
  email: string | null;
  role: string;
  isVerified: boolean;
  isSuspended: boolean;
  collegeId: string;
  collegeName: string;
  collegeShortName: string;
  universityId: string | null;
  universityName: string | null;
  branchId: string;
  branchName: string;
  activeRepId: string | null;
}

interface RepRecord {
  id: string;
  college_id: string;
  branch_id: string | null;
  user_id: string;
  title: string;
  permissions: unknown;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
  revoked_at: string | null;
  revoke_reason: string | null;
  colleges?: { id: string; name: string; short_name: string } | null;
  branches?: { id: string; name: string; short_name: string } | null;
  profiles?: {
    id: string;
    full_name: string;
    username: string | null;
    role: string;
    college_name_raw: string | null;
  } | null;
}

interface AuditEntry {
  id: string;
  action: string;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

interface SimpleOption {
  id: string;
  name: string;
  short_name?: string;
  college_id?: string;
}

export function AdminRepresentativesClient() {
  const [reps, setReps] = useState<RepRecord[]>([]);
  const [candidates, setCandidates] = useState<CandidateUser[]>([]);
  const [colleges, setColleges] = useState<SimpleOption[]>([]);
  const [universities, setUniversities] = useState<SimpleOption[]>([]);
  const [branches, setBranches] = useState<SimpleOption[]>([]);
  const [auditHistory, setAuditHistory] = useState<AuditEntry[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [q, setQ] = useState('');
  const [collegeFilter, setCollegeFilter] = useState('');
  const [universityFilter, setUniversityFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  // Appointment Form
  const [selectedUser, setSelectedUser] = useState<CandidateUser | null>(null);
  const [assignCollegeId, setAssignCollegeId] = useState('');
  const [assignBranchId, setAssignBranchId] = useState('');
  const [assignTitle, setAssignTitle] = useState('Official College Representative');
  const [assignNotes, setAssignNotes] = useState('');
  const [assignPermissions, setAssignPermissions] = useState<RepPermissionsMap>({
    ...DEFAULT_REP_PERMISSIONS,
  });
  const [confirmAppointOpen, setConfirmAppointOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Edit / Revoke state
  const [editingRep, setEditingRep] = useState<RepRecord | null>(null);
  const [editCollegeId, setEditCollegeId] = useState('');
  const [editBranchId, setEditBranchId] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editPermissions, setEditPermissions] = useState<RepPermissionsMap>({
    ...DEFAULT_REP_PERMISSIONS,
  });
  const [revokeTarget, setRevokeTarget] = useState<RepRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  const showToast = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ text, type });
    window.setTimeout(() => setToast(null), 4000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set('q', q.trim());
      if (collegeFilter) sp.set('collegeId', collegeFilter);
      if (universityFilter) sp.set('universityId', universityFilter);
      if (branchFilter) sp.set('branchIds', branchFilter);
      if (roleFilter) sp.set('role', roleFilter);

      const res = await fetch(`/api/admin/representatives?${sp.toString()}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        representatives?: RepRecord[];
        candidates?: CandidateUser[];
        colleges?: SimpleOption[];
        universities?: SimpleOption[];
        branches?: SimpleOption[];
        auditHistory?: AuditEntry[];
        error?: string;
      };
      if (!res.ok) {
        setLoadError(json.error || 'Could not load representatives data.');
        return;
      }
      setReps(json.representatives ?? []);
      setCandidates(json.candidates ?? []);
      setColleges(json.colleges ?? []);
      setUniversities(json.universities ?? []);
      setBranches(json.branches ?? []);
      setAuditHistory(json.auditHistory ?? []);
    } catch {
      setLoadError('Network error while loading College Representatives.');
    } finally {
      setLoading(false);
    }
  }, [branchFilter, collegeFilter, q, roleFilter, universityFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchData();
    }, 220);
    return () => window.clearTimeout(timer);
  }, [fetchData]);

  const assignBranches = useMemo(
    () => branches.filter((b) => b.college_id === assignCollegeId),
    [assignCollegeId, branches],
  );
  const editBranches = useMemo(
    () => branches.filter((b) => b.college_id === editCollegeId),
    [branches, editCollegeId],
  );

  const activeReps = reps.filter((r) => r.is_active);
  const revokedReps = reps.filter((r) => !r.is_active);

  const selectCandidateForAppointment = (user: CandidateUser) => {
    setSelectedUser(user);
    setAssignCollegeId(user.collegeId || colleges[0]?.id || '');
    setAssignBranchId('');
    setAssignTitle('Official College Representative');
    setAssignNotes('');
    setAssignPermissions({ ...DEFAULT_REP_PERMISSIONS });
    setModalError(null);
  };

  const confirmAppoint = async () => {
    if (!selectedUser || !assignCollegeId) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await fetch('/api/admin/representatives', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: selectedUser.id,
          collegeId: assignCollegeId,
          branchId: assignBranchId || null,
          title: assignTitle.trim() || 'Official College Representative',
          notes: assignNotes.trim(),
          permissions: assignPermissions,
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setModalError(json.error || 'Appointment failed.');
        return;
      }
      setConfirmAppointOpen(false);
      setSelectedUser(null);
      showToast(json.message || 'Student appointed as Verified College Representative.');
      await fetchData();
    } catch {
      setModalError('Network error while appointing representative.');
    } finally {
      setBusy(false);
    }
  };

  const saveEditRep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRep) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/representatives', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update',
          repId: editingRep.id,
          collegeId: editCollegeId,
          branchId: editBranchId || null,
          title: editTitle.trim() || 'Official College Representative',
          permissions: editPermissions,
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        showToast(json.error || 'Could not update permissions.', 'err');
        return;
      }
      setEditingRep(null);
      showToast(json.message || 'Representative permissions updated.');
      await fetchData();
    } catch {
      showToast('Network error while saving permissions.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await fetch('/api/admin/representatives', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'revoke',
          repId: revokeTarget.id,
          reason: revokeReason.trim(),
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setModalError(json.error || 'Could not revoke representative.');
        return;
      }
      setRevokeTarget(null);
      setRevokeReason('');
      showToast(json.message || 'Representative revoked and badge removed.');
      await fetchData();
    } catch {
      setModalError('Network error while revoking representative.');
    } finally {
      setBusy(false);
    }
  };

  const assignedCollegeObj = colleges.find((c) => c.id === assignCollegeId);
  const assignedBranchObj = branches.find((b) => b.id === assignBranchId);
  const enabledAssignLabels = REP_PERMISSION_KEYS.filter((k) => assignPermissions[k]).map(
    (k) => REP_PERMISSION_LABELS[k].label,
  );

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="status"
          className={cn(
            'fixed left-4 right-4 bottom-24 z-50 rounded-full border px-4 py-2 text-center text-xs font-medium shadow-lg backdrop-blur-xl sm:left-auto sm:right-6 sm:w-auto sm:text-left',
            toast.type === 'err'
              ? 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300'
              : 'border-[var(--accent-border)] bg-[var(--glass-surface-strong)] text-[var(--text-primary)]',
          )}
        >
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="liquid-card flex flex-wrap items-end justify-between gap-4 p-6 sm:p-8">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/35 bg-blue-500/10 px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-blue-600 dark:text-sky-400">
            <BadgeCheck className="h-3.5 w-3.5 fill-[#2563EB] text-white" aria-hidden="true" />
            <span>Super Admin Governance</span>
          </span>
          <h1 className="mt-2 font-serif text-3xl font-medium text-[var(--text-primary)]">
            College Representatives
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-[var(--text-secondary)] sm:text-sm">
            Promote existing registered students into scoped Verified College Representatives,
            customize granular permissions, and maintain full audit history.
          </p>
        </div>

        <LiquidButton
          variant="secondary"
          size="sm"
          disabled={loading}
          onClick={() => void fetchData()}
          className="rounded-full"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          <span>Refresh</span>
        </LiquidButton>
      </div>

      {loadError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {loadError}
          </span>
          <button type="button" onClick={() => void fetchData()} className="rounded-full border border-current/30 px-3 py-1 font-semibold">
            Retry
          </button>
        </div>
      )}

      {/* Search & Appoint Existing Registered Student */}
      <div className="liquid-card space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <UserCheck className="h-4 w-4 text-[var(--accent)]" />
            Appoint Existing Registered Student
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            {candidates.length} students matching filters
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, @username, email..."
              className="liquid-input h-9 pr-3 pl-8 text-xs"
            />
          </div>
          <select value={collegeFilter} onChange={(e) => setCollegeFilter(e.target.value)} className="liquid-input h-9 px-3 text-xs">
            <option value="">All Colleges</option>
            {colleges.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select value={universityFilter} onChange={(e) => setUniversityFilter(e.target.value)} className="liquid-input h-9 px-3 text-xs">
            <option value="">All Universities</option>
            {universities.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
          <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="liquid-input h-9 px-3 text-xs">
            <option value="">All Branches</option>
            {deduplicateBranches(
              branches.map((b) => ({
                id: b.id,
                name: b.name,
                shortName: b.short_name,
                collegeId: b.college_id,
              })),
            ).map((b) => (
              <option key={b.key} value={b.branchIds.join(',')}>
                {b.name}
              </option>
            ))}
          </select>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="liquid-input h-9 px-3 text-xs">
            <option value="">All Roles</option>
            <option value="student">Student</option>
            <option value="moderator">Moderator</option>
            <option value="admin">Admin</option>
            <option value="super_admin">Super Admin</option>
          </select>
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-[var(--glass-stroke)]/60 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)]">
          {loading ? (
            <div className="space-y-2 p-4">
              <div className="liquid-skeleton h-10 rounded-xl" />
              <div className="liquid-skeleton h-10 rounded-xl" />
            </div>
          ) : candidates.length === 0 ? (
            <p className="p-6 text-center text-xs text-[var(--text-muted)]">
              No registered users match your filters.
            </p>
          ) : (
            candidates.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <span>{u.fullName}</span>
                    <IdentityBadge
                      isSuperAdmin={u.role === 'super_admin' && !u.isSuspended}
                      isCollegeRep={Boolean(u.activeRepId)}
                      size="xs"
                    />
                    {u.username && (
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">@{u.username}</span>
                    )}
                    <span className="rounded-full border border-[var(--glass-stroke)] px-2 py-0.5 font-mono text-[9px] uppercase text-[var(--text-secondary)]">
                      {u.role}
                    </span>
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {u.email ? `${u.email} · ` : ''}
                    {u.collegeName}
                    {u.universityName ? ` (${u.universityName})` : ''} · {u.branchName}
                  </p>
                </div>
                {u.isSuspended ? (
                  <span className="font-mono text-[10px] uppercase text-red-500">Suspended</span>
                ) : u.activeRepId ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/12 px-3 py-1 text-[10px] font-semibold text-blue-600 dark:text-sky-400">
                    Active Rep
                  </span>
                ) : (
                  <LiquidButton
                    variant="secondary"
                    size="sm"
                    onClick={() => selectCandidateForAppointment(u)}
                    className="rounded-full"
                  >
                    Select to Appoint
                  </LiquidButton>
                )}
              </div>
            ))
          )}
        </div>

        {/* Appointment Configuration Drawer */}
        {selectedUser && (
          <div className="space-y-4 rounded-2xl border border-blue-500/35 bg-blue-500/6 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                  Configure Appointment: {selectedUser.fullName}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {selectedUser.username ? `@${selectedUser.username} · ` : ''}
                  {selectedUser.universityName ? `${selectedUser.universityName} · ` : ''}
                  {selectedUser.collegeName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Assigned College *</label>
                <select
                  value={assignCollegeId}
                  onChange={(e) => {
                    setAssignCollegeId(e.target.value);
                    setAssignBranchId('');
                  }}
                  className="liquid-input h-9 px-3 text-xs"
                >
                  <option value="">Select college...</option>
                  {colleges.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Branch Scope (Optional)</label>
                <select
                  value={assignBranchId}
                  onChange={(e) => setAssignBranchId(e.target.value)}
                  className="liquid-input h-9 px-3 text-xs"
                >
                  <option value="">College-wide (All Branches)</option>
                  {assignBranches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Official Title</label>
                <input
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  className="liquid-input h-9 px-3 text-xs"
                  maxLength={80}
                />
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold text-[var(--text-primary)]">
                Grant Scoped Permissions
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {REP_PERMISSION_KEYS.map((key) => (
                  <label
                    key={key}
                    className="flex items-start gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-2.5 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={assignPermissions[key]}
                      onChange={(e) =>
                        setAssignPermissions((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="mt-0.5 accent-[#2563EB]"
                    />
                    <span>
                      <strong className="block text-[var(--text-primary)]">
                        {REP_PERMISSION_LABELS[key].label}
                      </strong>
                      <span className="text-[10px] text-[var(--text-secondary)]">
                        {REP_PERMISSION_LABELS[key].description}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <input
              value={assignNotes}
              onChange={(e) => setAssignNotes(e.target.value)}
              placeholder="Internal appointment note (recorded in audit history)..."
              className="liquid-input h-9 px-3 text-xs"
            />

            <div className="flex justify-end">
              <LiquidButton
                variant="primary"
                size="sm"
                disabled={!assignCollegeId}
                onClick={() => {
                  setModalError(null);
                  setConfirmAppointOpen(true);
                }}
                className="rounded-full"
              >
                <BadgeCheck className="h-4 w-4" />
                <span>Review &amp; Appoint Representative</span>
              </LiquidButton>
            </div>
          </div>
        )}
      </div>

      {/* Active Representatives */}
      <div className="liquid-card space-y-4 p-6">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-sky-400" />
          Active Verified Representatives ({activeReps.length})
        </h2>

        {activeReps.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No active College Representatives yet.</p>
        ) : (
          <div className="space-y-3">
            {activeReps.map((rep) => {
              const perms = normalizeRepPermissions(rep.permissions);
              const enabled = REP_PERMISSION_KEYS.filter((k) => perms[k]);
              return (
                <div
                  key={rep.id}
                  className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-xs"
                >
                  <div className="space-y-1.5">
                    <p className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      <span>{rep.profiles?.full_name || rep.user_id}</span>
                      <VerifiedRepBadge size="sm" showLabel />
                      {rep.profiles?.username && (
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          @{rep.profiles.username}
                        </span>
                      )}
                    </p>
                    <p className="text-[var(--text-secondary)]">
                      {rep.title} · {rep.colleges?.name || rep.college_id} ·{' '}
                      <strong>{rep.branches?.name || 'College-wide'}</strong>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {enabled.map((k) => (
                        <span
                          key={k}
                          className="rounded-full border border-blue-500/25 bg-blue-500/8 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase text-blue-700 dark:text-sky-300"
                        >
                          {REP_PERMISSION_LABELS[k].label}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <LiquidButton
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditingRep(rep);
                        setEditCollegeId(rep.college_id);
                        setEditBranchId(rep.branch_id ?? '');
                        setEditTitle(rep.title);
                        setEditPermissions(normalizeRepPermissions(rep.permissions));
                      }}
                      className="rounded-full"
                    >
                      Edit Scope
                    </LiquidButton>
                    <button
                      type="button"
                      onClick={() => {
                        setModalError(null);
                        setRevokeReason('');
                        setRevokeTarget(rep);
                      }}
                      className="inline-flex h-9 items-center gap-1 rounded-full border border-red-500/35 px-3 text-xs font-semibold text-red-600 hover:bg-red-500/10 dark:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Revoke
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Scope & Permissions Form */}
      {editingRep && (
        <form onSubmit={(e) => void saveEditRep(e)} className="liquid-card space-y-4 border-blue-500/35 p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-xl font-medium">
              Edit Permissions: {editingRep.profiles?.full_name || editingRep.user_id}
            </h3>
            <button type="button" onClick={() => setEditingRep(null)} className="text-xs text-[var(--text-secondary)]">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={editCollegeId}
              onChange={(e) => {
                setEditCollegeId(e.target.value);
                setEditBranchId('');
              }}
              className="liquid-input h-9 px-3 text-xs"
            >
              {colleges.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select value={editBranchId} onChange={(e) => setEditBranchId(e.target.value)} className="liquid-input h-9 px-3 text-xs">
              <option value="">College-wide (All Branches)</option>
              {editBranches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="liquid-input h-9 px-3 text-xs" />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {REP_PERMISSION_KEYS.map((key) => (
              <label key={key} className="flex items-center gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-2.5 text-xs">
                <input
                  type="checkbox"
                  checked={editPermissions[key]}
                  onChange={(e) =>
                    setEditPermissions((prev) => ({ ...prev, [key]: e.target.checked }))
                  }
                  className="accent-[#2563EB]"
                />
                <span className="font-medium text-[var(--text-primary)]">{REP_PERMISSION_LABELS[key].label}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <LiquidButton type="submit" variant="primary" size="sm" loading={busy} className="rounded-full">
              Save Changes
            </LiquidButton>
          </div>
        </form>
      )}

      {/* Revoked History & Audit Trail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="liquid-card p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Revoked Appointments ({revokedReps.length})
          </h2>
          {revokedReps.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--text-muted)]">No revoked appointments recorded.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--glass-stroke)]/50 text-xs">
              {revokedReps.map((r) => (
                <li key={r.id} className="py-2.5">
                  <p className="font-semibold text-[var(--text-primary)]">
                    {r.profiles?.full_name || r.user_id} · {r.colleges?.short_name || 'College'}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    Revoked: {r.revoked_at ? new Date(r.revoked_at).toLocaleString('en-IN') : '—'}
                    {r.revoke_reason ? ` · Reason: ${r.revoke_reason}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="liquid-card p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Representative Audit History ({auditHistory.length})
          </h2>
          {auditHistory.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--text-muted)]">No representative audit events yet.</p>
          ) : (
            <ul className="mt-3 max-h-64 overflow-y-auto divide-y divide-[var(--glass-stroke)]/50 text-xs">
              {auditHistory.map((log) => (
                <li key={log.id} className="py-2.5">
                  <p className="font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                    {log.action} · {new Date(log.created_at).toLocaleString('en-IN')}
                  </p>
                  <p className="text-[var(--text-secondary)]">{log.reason || 'Recorded action'}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Required Appointment Confirmation Dialog */}
      <AdminConfirmModal
        open={confirmAppointOpen && Boolean(selectedUser)}
        title="Are you sure you want to appoint this student as a College Representative?"
        description="This immediately grants scoped college management permissions and activates the blue Verified College Representative badge."
        confirmLabel="Confirm Appointment"
        busy={busy}
        errorMessage={modalError}
        onCancel={() => !busy && setConfirmAppointOpen(false)}
        onConfirm={() => void confirmAppoint()}
        extraContent={
          selectedUser && (
            <div className="space-y-1.5 rounded-xl border border-blue-500/30 bg-blue-500/6 p-3 text-xs">
              <p><strong>Student Name:</strong> {selectedUser.fullName}</p>
              <p><strong>Username:</strong> {selectedUser.username ? `@${selectedUser.username}` : 'Not set'}</p>
              <p><strong>College:</strong> {assignedCollegeObj?.name || selectedUser.collegeName}</p>
              <p><strong>University:</strong> {selectedUser.universityName || 'Not specified'}</p>
              <p><strong>Assigned Branch:</strong> {assignedBranchObj?.name || 'College-wide (All Branches)'}</p>
              <p><strong>Permissions:</strong> {enabledAssignLabels.join(', ') || 'None'}</p>
            </div>
          )
        }
      />

      {/* Revoke Confirmation Dialog */}
      <AdminConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke College Representative?"
        description={`Removing representative privileges from ${revokeTarget?.profiles?.full_name || ''} immediately removes their blue Verified College Representative badge and /rep access.`}
        confirmLabel="Revoke Permissions"
        destructive
        busy={busy}
        reasonRequired
        reasonValue={revokeReason}
        onReasonChange={setRevokeReason}
        errorMessage={modalError}
        onCancel={() => !busy && setRevokeTarget(null)}
        onConfirm={() => void confirmRevoke()}
      />
    </div>
  );
}
