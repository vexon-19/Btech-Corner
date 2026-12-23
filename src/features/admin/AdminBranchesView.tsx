'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  GitBranch,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ToggleLeft,
  ToggleRight,
  X,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { cn } from '@/lib/utils';
import type { CollegeBranchMappingItem, MasterBranchItem } from '@/types/admin';

interface CollegeRow {
  id: string;
  code: string;
  name: string;
  short_name: string;
  city: string;
  state: string;
  is_active: boolean;
}

interface BranchesApiResponse {
  masterBranches: MasterBranchItem[];
  colleges: CollegeRow[];
  mappings: CollegeBranchMappingItem[];
  totalMappings?: number;
  isSuperAdmin: boolean;
  migrationMissing?: boolean;
  error?: string;
}

export function AdminBranchesView() {
  const [masterBranches, setMasterBranches] = useState<MasterBranchItem[]>([]);
  const [colleges, setColleges] = useState<CollegeRow[]>([]);
  const [mappings, setMappings] = useState<CollegeBranchMappingItem[]>([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Create / Edit Master Branch modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<MasterBranchItem | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formShortName, setFormShortName] = useState('');
  const [formSemesters, setFormSemesters] = useState('8');
  const [formOrder, setFormOrder] = useState('50');
  const [formActive, setFormActive] = useState(true);
  const [formApplyAll, setFormApplyAll] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Confirm toggle master branch status
  const [toggleTarget, setToggleTarget] = useState<MasterBranchItem | null>(null);

  // Manage College Availability modal
  const [availabilityBranch, setAvailabilityBranch] = useState<MasterBranchItem | null>(null);
  const [collegeSearch, setCollegeSearch] = useState('');
  const [collegeStateFilter, setCollegeStateFilter] = useState('all');
  const [collegeAvailFilter, setCollegeAvailFilter] = useState<'all' | 'enabled' | 'disabled'>('all');

  const showToast = useCallback((text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/admin/branches', { cache: 'no-store' });
      const json = (await res.json()) as BranchesApiResponse;
      if (!res.ok) {
        setMigrationMissing(Boolean(json.migrationMissing));
        setLoadError(json.error || 'Could not load master branch catalog.');
        return;
      }
      setMigrationMissing(false);
      setMasterBranches(json.masterBranches ?? []);
      setColleges(json.colleges ?? []);
      setMappings(json.mappings ?? []);
      setIsSuperAdmin(Boolean(json.isSuperAdmin));
    } catch {
      setLoadError('Network error while loading academic branches.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/branches', { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json()) as BranchesApiResponse;
        if (!active) return;
        if (!res.ok) {
          setMigrationMissing(Boolean(json.migrationMissing));
          setLoadError(json.error || 'Could not load master branch catalog.');
          return;
        }
        setMigrationMissing(false);
        setMasterBranches(json.masterBranches ?? []);
        setColleges(json.colleges ?? []);
        setMappings(json.mappings ?? []);
        setIsSuperAdmin(Boolean(json.isSuperAdmin));
      })
      .catch(() => {
        if (active) setLoadError('Network error while loading academic branches.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeColleges = useMemo(
    () => colleges.filter((c) => c.is_active),
    [colleges],
  );

  const uniqueStates = useMemo(() => {
    const s = new Set<string>();
    for (const c of colleges) {
      if (c.state) s.add(c.state);
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [colleges]);

  const filteredMasters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return masterBranches.filter((mb) => {
      if (statusFilter === 'active' && !mb.isActive) return false;
      if (statusFilter === 'inactive' && mb.isActive) return false;
      if (!q) return true;
      return (
        mb.name.toLowerCase().includes(q) ||
        mb.code.toLowerCase().includes(q) ||
        mb.shortName.toLowerCase().includes(q)
      );
    });
  }, [masterBranches, search, statusFilter]);

  const totalActiveBranches = useMemo(
    () => masterBranches.filter((mb) => mb.isActive).length,
    [masterBranches],
  );

  const openCreateModal = () => {
    setEditingBranch(null);
    setFormCode('');
    setFormName('');
    setFormShortName('');
    setFormSemesters('8');
    setFormOrder(String((masterBranches.length + 1) * 1));
    setFormActive(true);
    setFormApplyAll(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (mb: MasterBranchItem) => {
    setEditingBranch(mb);
    setFormCode(mb.code);
    setFormName(mb.name);
    setFormShortName(mb.shortName);
    setFormSemesters(String(mb.defaultSemesters));
    setFormOrder(String(mb.displayOrder));
    setFormActive(mb.isActive);
    setFormApplyAll(false);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const normCode = formCode.trim().toUpperCase();
    const normName = formName.trim().toLowerCase();

    const dupLocal = masterBranches.find(
      (mb) =>
        mb.id !== editingBranch?.id &&
        (mb.code.trim().toUpperCase() === normCode ||
          mb.name.trim().toLowerCase() === normName),
    );
    if (dupLocal) {
      setFormError(
        `Duplicate branch: "${dupLocal.name}" (${dupLocal.code}) already exists in the master catalog.`,
      );
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/admin/branches', {
        method: editingBranch ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editingBranch
            ? {
                action: 'update_master',
                id: editingBranch.id,
                code: normCode,
                name: formName.trim(),
                shortName: formShortName.trim(),
                defaultSemesters: Number(formSemesters),
                displayOrder: Number(formOrder),
                isActive: formActive,
              }
            : {
                code: normCode,
                name: formName.trim(),
                shortName: formShortName.trim(),
                defaultSemesters: Number(formSemesters),
                displayOrder: Number(formOrder),
                isActive: formActive,
                applyToAllColleges: formApplyAll,
              },
        ),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setFormError(json.error || 'Could not save master branch.');
        return;
      }
      setModalOpen(false);
      showToast(json.message || 'Master branch saved.');
      await fetchData();
    } catch {
      setFormError('Network error while saving branch.');
    } finally {
      setBusy(false);
    }
  };

  const confirmToggleActive = async () => {
    if (!toggleTarget) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/branches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle_master_active',
          id: toggleTarget.id,
          isActive: !toggleTarget.isActive,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        showToast(json.error || 'Could not update branch status.', 'err');
        return;
      }
      setToggleTarget(null);
      showToast(json.message || 'Branch status updated.');
      await fetchData();
    } catch {
      showToast('Network error while toggling branch status.', 'err');
    } finally {
      setBusy(false);
    }
  };

  // Mapping lookup for currently opened Manage College Availability modal
  const availabilityMappingByCollegeId = useMemo(() => {
    const map = new Map<string, CollegeBranchMappingItem>();
    if (!availabilityBranch) return map;
    for (const m of mappings) {
      if (m.masterBranchId === availabilityBranch.id) {
        map.set(m.collegeId, m);
      }
    }
    return map;
  }, [availabilityBranch, mappings]);

  const filteredAvailabilityColleges = useMemo(() => {
    const q = collegeSearch.trim().toLowerCase();
    return colleges.filter((c) => {
      if (collegeStateFilter !== 'all' && c.state !== collegeStateFilter) return false;
      const mapping = availabilityMappingByCollegeId.get(c.id);
      const enabled = Boolean(mapping?.isActive);
      if (collegeAvailFilter === 'enabled' && !enabled) return false;
      if (collegeAvailFilter === 'disabled' && enabled) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.short_name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    });
  }, [
    availabilityMappingByCollegeId,
    collegeAvailFilter,
    collegeSearch,
    collegeStateFilter,
    colleges,
  ]);

  const handleToggleCollegeAvailability = async (college: CollegeRow, nextAvailable: boolean) => {
    if (!availabilityBranch || !isSuperAdmin) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/branches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_college_availability',
          masterBranchId: availabilityBranch.id,
          collegeId: college.id,
          isAvailable: nextAvailable,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        showToast(json.error || 'Could not update college availability.', 'err');
        return;
      }
      showToast(
        `${availabilityBranch.shortName} ${nextAvailable ? 'enabled' : 'disabled'} for ${college.short_name}.`,
      );
      await fetchData();
    } catch {
      showToast('Network error updating availability.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkAvailability = async (nextAvailable: boolean) => {
    if (!availabilityBranch || !isSuperAdmin || filteredAvailabilityColleges.length === 0) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/branches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bulk_set_availability',
          masterBranchId: availabilityBranch.id,
          collegeIds: filteredAvailabilityColleges.map((c) => c.id),
          isAvailable: nextAvailable,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        showToast(json.error || 'Could not update bulk availability.', 'err');
        return;
      }
      showToast(json.message || 'College availability updated.');
      await fetchData();
    } catch {
      showToast('Network error updating bulk availability.', 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="status"
          className={cn(
            'fixed right-4 bottom-6 z-50 rounded-full border px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-xl',
            toast.type === 'err'
              ? 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300'
              : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
          )}
        >
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
            Centralized Academic Catalog
          </p>
          <h1 className="font-serif text-3xl font-medium text-[var(--text-primary)]">
            Academic Branches
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">
            Each unique engineering branch lives once in the master catalog. Manage college-wise
            branch offerings separately without duplicating branch definitions or breaking existing
            student and resource links.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LiquidButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={() => void fetchData()}
            className="rounded-full"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />
            <span>Refresh</span>
          </LiquidButton>

          {isSuperAdmin ? (
            <LiquidButton
              type="button"
              variant="primary"
              size="sm"
              disabled={migrationMissing}
              onClick={openCreateModal}
              className="rounded-full"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Master Branch</span>
            </LiquidButton>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Super Admin to Edit
            </span>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="liquid-card p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Unique Branches
          </p>
          <p className="mt-1.5 font-serif text-3xl font-medium text-[var(--text-primary)]">
            {loading ? '—' : masterBranches.length}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Deduplicated master catalog
          </p>
        </div>

        <div className="liquid-card p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Active Branches
          </p>
          <p className="mt-1.5 font-serif text-3xl font-medium text-emerald-600 dark:text-emerald-400">
            {loading ? '—' : totalActiveBranches}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Available for new selections
          </p>
        </div>

        <div className="liquid-card p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Active Colleges
          </p>
          <p className="mt-1.5 font-serif text-3xl font-medium text-[var(--text-primary)]">
            {loading ? '—' : activeColleges.length}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Across {uniqueStates.length} states &amp; UTs
          </p>
        </div>

        <div className="liquid-card p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            College Mappings
          </p>
          <p className="mt-1.5 font-serif text-3xl font-medium text-[var(--accent)]">
            {loading ? '—' : mappings.length}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Preserved legacy branch links
          </p>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-xs text-red-700 dark:text-red-300"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={() => void fetchData()}
            className="rounded-full border border-current/30 px-3 py-1 font-semibold hover:bg-red-500/10"
          >
            Retry
          </button>
        </div>
      )}

      {/* Search & Filter */}
      <div className="liquid-card space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by branch name or code..."
              className="liquid-input h-10 pr-3 pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'active', 'inactive'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={cn(
                  'rounded-full border px-3 py-1.5 text-[11px] font-semibold capitalize transition-colors',
                  statusFilter === tab
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Master Branches Table (Desktop) / Cards (Mobile) */}
        {loading ? (
          <div className="space-y-2.5">
            <div className="liquid-skeleton h-14 rounded-xl" />
            <div className="liquid-skeleton h-14 rounded-xl" />
            <div className="liquid-skeleton h-14 rounded-xl" />
          </div>
        ) : filteredMasters.length === 0 ? (
          <p className="py-10 text-center text-sm text-[var(--text-muted)]">
            No master branches match your search.
          </p>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--glass-stroke)] font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-2.5 pr-3">Code</th>
                    <th className="py-2.5 pr-3">Branch Title</th>
                    <th className="py-2.5 pr-3">Semesters</th>
                    <th className="py-2.5 pr-3">Colleges Offered</th>
                    <th className="py-2.5 pr-3">Usage</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-stroke)]/60">
                  {filteredMasters.map((mb) => (
                    <tr key={mb.id} className="hover:bg-[var(--glass-surface-subtle)]/50">
                      <td className="py-3 pr-3 font-mono font-semibold text-[var(--accent)]">
                        {mb.code}
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-[var(--text-primary)]">{mb.name}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">Short: {mb.shortName}</p>
                      </td>
                      <td className="py-3 pr-3 text-[var(--text-secondary)]">
                        {mb.defaultSemesters}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                          <Building2 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                          {mb.activeCollegeCount} / {colleges.length}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-[var(--text-secondary)]">
                        {mb.studentsCount} students · {mb.resourcesCount} resources
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold',
                            mb.isActive
                              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'border-[var(--glass-stroke)] bg-[var(--glass-surface)] text-[var(--text-muted)]',
                          )}
                        >
                          {mb.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAvailabilityBranch(mb);
                              setCollegeSearch('');
                              setCollegeStateFilter('all');
                              setCollegeAvailFilter('all');
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] hover:opacity-90"
                          >
                            <GitBranch className="h-3 w-3" aria-hidden="true" />
                            <span>College Availability</span>
                          </button>
                          {isSuperAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(mb)}
                                className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                              >
                                <Edit3 className="h-3 w-3" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setToggleTarget(mb)}
                                aria-label={mb.isActive ? `Deactivate ${mb.name}` : `Activate ${mb.name}`}
                                className="inline-flex items-center rounded-full border border-[var(--glass-stroke)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                              >
                                {mb.isActive ? (
                                  <ToggleRight className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <ToggleLeft className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-2.5 lg:hidden">
              {filteredMasters.map((mb) => (
                <div
                  key={mb.id}
                  className="space-y-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] font-semibold text-[var(--accent)]">
                        {mb.code}
                      </span>
                      <p className="mt-0.5 font-semibold text-[var(--text-primary)]">{mb.name}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        {mb.activeCollegeCount}/{colleges.length} colleges · {mb.studentsCount}{' '}
                        students · {mb.resourcesCount} resources
                      </p>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                        mb.isActive
                          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'border-[var(--glass-stroke)] text-[var(--text-muted)]',
                      )}
                    >
                      {mb.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAvailabilityBranch(mb);
                        setCollegeSearch('');
                        setCollegeStateFilter('all');
                        setCollegeAvailFilter('all');
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent)]"
                    >
                      <GitBranch className="h-3 w-3" aria-hidden="true" />
                      Manage Colleges
                    </button>
                    {isSuperAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(mb)}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-primary)]"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setToggleTarget(mb)}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)]"
                        >
                          {mb.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Master Branch Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingBranch ? 'Edit Master Branch' : 'Add Master Branch'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={(e) => void handleSaveMaster(e)}
            className="liquid-panel-strong w-full max-w-md space-y-4 rounded-3xl p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                  {editingBranch ? 'Edit Master Branch' : 'Add Master Branch'}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Duplicate branch codes and titles are blocked automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !busy && setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--glass-surface-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
              >
                {formError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                  Branch Code *
                </label>
                <input
                  required
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                  placeholder="e.g. CSE-IOT"
                  className="liquid-input h-9 px-3 font-mono text-xs uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                  Short Name *
                </label>
                <input
                  required
                  value={formShortName}
                  onChange={(e) => setFormShortName(e.target.value)}
                  placeholder="e.g. CSE IoT"
                  className="liquid-input h-9 px-3 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                Canonical Full Name *
              </label>
              <input
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. CSE – Internet of Things"
                className="liquid-input h-9 px-3 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                  Default Semesters
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  required
                  value={formSemesters}
                  onChange={(e) => setFormSemesters(e.target.value)}
                  className="liquid-input h-9 px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                  Display Order
                </label>
                <input
                  type="number"
                  min={0}
                  max={999}
                  required
                  value={formOrder}
                  onChange={(e) => setFormOrder(e.target.value)}
                  className="liquid-input h-9 px-3 text-xs"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={formActive}
                onChange={(e) => setFormActive(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span>Active in master catalog</span>
            </label>

            {!editingBranch && (
              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={formApplyAll}
                  onChange={(e) => setFormApplyAll(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span>Enable immediately across all {activeColleges.length} active colleges</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <LiquidButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => setModalOpen(false)}
                className="rounded-full"
              >
                Cancel
              </LiquidButton>
              <LiquidButton
                type="submit"
                variant="primary"
                size="sm"
                loading={busy}
                className="rounded-full"
              >
                {editingBranch ? 'Save Changes' : 'Create Branch'}
              </LiquidButton>
            </div>
          </form>
        </div>
      )}

      {/* Manage College Availability Modal */}
      {availabilityBranch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Manage College Availability for ${availabilityBranch.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 sm:p-5 backdrop-blur-sm"
        >
          <div className="liquid-panel-strong flex max-h-[88dvh] w-full max-w-2xl flex-col rounded-3xl p-4 sm:p-6">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--glass-stroke)] pb-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  Manage College Availability · {availabilityBranch.code}
                </p>
                <h2 className="truncate font-serif text-xl font-medium text-[var(--text-primary)]">
                  {availabilityBranch.name}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Disabling a college hides this branch for new selections while preserving all
                  existing student profiles and resources.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAvailabilityBranch(null)}
                aria-label="Close availability manager"
                className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--glass-surface-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="relative sm:col-span-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={collegeSearch}
                  onChange={(e) => setCollegeSearch(e.target.value)}
                  placeholder="Search college..."
                  className="liquid-input h-9 pr-2 pl-8 text-xs"
                />
              </div>
              <select
                value={collegeStateFilter}
                onChange={(e) => setCollegeStateFilter(e.target.value)}
                className="liquid-input h-9 px-3 text-xs"
              >
                <option value="all">All States &amp; UTs</option>
                {uniqueStates.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <select
                value={collegeAvailFilter}
                onChange={(e) =>
                  setCollegeAvailFilter(e.target.value as 'all' | 'enabled' | 'disabled')
                }
                className="liquid-input h-9 px-3 text-xs"
              >
                <option value="all">All Colleges ({colleges.length})</option>
                <option value="enabled">Enabled Only</option>
                <option value="disabled">Disabled / Unmapped</option>
              </select>
            </div>

            {isSuperAdmin && filteredAvailabilityColleges.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-[var(--text-secondary)]">
                  Showing {filteredAvailabilityColleges.length} college
                  {filteredAvailabilityColleges.length === 1 ? '' : 's'}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleBulkAvailability(true)}
                    className="rounded-full border border-emerald-500/35 bg-emerald-500/12 px-3 py-1 font-semibold text-emerald-700 hover:opacity-90 disabled:opacity-50 dark:text-emerald-300"
                  >
                    Enable Shown
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleBulkAvailability(false)}
                    className="rounded-full border border-red-500/35 bg-red-500/10 px-3 py-1 font-semibold text-red-700 hover:opacity-90 disabled:opacity-50 dark:text-red-300"
                  >
                    Disable Shown
                  </button>
                </div>
              </div>
            )}

            <div className="mt-3 flex-1 overflow-y-auto divide-y divide-[var(--glass-stroke)]/60 pr-1">
              {filteredAvailabilityColleges.map((c) => {
                const mapping = availabilityMappingByCollegeId.get(c.id);
                const enabled = Boolean(mapping?.isActive);
                const usageCount = (mapping?.studentsCount ?? 0) + (mapping?.resourcesCount ?? 0);
                return (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-[var(--text-primary)]">{c.name}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {c.city}, {c.state}
                        {usageCount > 0 && (
                          <span className="ml-2 font-medium text-[var(--accent)]">
                            · {mapping?.studentsCount ?? 0} students, {mapping?.resourcesCount ?? 0}{' '}
                            resources
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!isSuperAdmin || busy}
                      onClick={() => void handleToggleCollegeAvailability(c, !enabled)}
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50',
                        enabled
                          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-muted)]',
                      )}
                    >
                      {enabled ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Offered
                        </>
                      ) : (
                        'Off'
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Master Branch Toggle */}
      <AdminConfirmModal
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.isActive
            ? `Deactivate "${toggleTarget.name}"?`
            : `Activate "${toggleTarget?.name}"?`
        }
        description={
          toggleTarget?.isActive
            ? 'New registrations and selectors will hide this branch across all colleges. Existing student profiles, resources, and college mappings stay completely intact.'
            : 'This branch will become available again wherever its college mapping is enabled.'
        }
        confirmLabel={toggleTarget?.isActive ? 'Deactivate Branch' : 'Activate Branch'}
        destructive={Boolean(toggleTarget?.isActive)}
        busy={busy}
        onCancel={() => !busy && setToggleTarget(null)}
        onConfirm={() => void confirmToggleActive()}
      />
    </div>
  );
}
