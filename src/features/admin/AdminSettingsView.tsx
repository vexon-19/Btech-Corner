'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  Crown,
  Eye,
  EyeOff,
  GitBranch,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Palette,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  UserCheck,
  X,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { useThemePreferences } from '@/components/theme/ThemeProvider';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { notifyAuthSessionUpdated } from '@/lib/auth-events';
import { deduplicateBranches } from '@/lib/branch-utils';
import { cn } from '@/lib/utils';
import type {
  AdminStudentListItem,
  PlatformSettingsRecord,
  StaffMemberItem,
} from '@/types/admin';
import type { AccentColor, ThemeMode } from '@/types';
import type { UserRole } from '@/types/auth';

interface CollegeRow {
  id: string;
  short_name: string;
  name: string;
}

interface MasterBranchRow {
  id: string;
  code: string;
  name: string;
  short_name: string;
  default_semesters: number;
  is_active: boolean;
  display_order: number;
}

interface BranchRow {
  id: string;
  master_branch_id?: string | null;
  college_id: string;
  code: string;
  name: string;
  short_name: string;
  total_semesters: number;
  is_active: boolean;
}

interface SemesterRow {
  id: number;
  number: number;
  label: string;
  is_active: boolean;
}

interface SubjectRow {
  id: string;
  college_id: string;
  branch_id: string;
  semester_id: number;
  code: string;
  name: string;
  is_active: boolean;
}

const ACCENTS: { id: AccentColor; label: string; dot: string }[] = [
  { id: 'blue', label: 'Royal Blue', dot: 'bg-blue-600' },
  { id: 'violet', label: 'Indigo Violet', dot: 'bg-violet-600' },
  { id: 'emerald', label: 'Emerald', dot: 'bg-emerald-600' },
  { id: 'orange', label: 'Amber', dot: 'bg-orange-500' },
];

export function AdminSettingsView({
  currentAdmin,
  initialSettings,
  emailAlertState,
  initialStaff,
  colleges,
  initialMasterBranches,
  initialBranches,
  semesters,
  initialSubjects,
}: {
  currentAdmin: {
    userId: string;
    fullName: string;
    email: string | null;
    role: UserRole;
    adminUsername: string | null;
    collegeName: string;
  };
  initialSettings: PlatformSettingsRecord;
  emailAlertState?: {
    configured: boolean;
    recipient: string;
    fromAddress: string;
  };
  initialStaff: StaffMemberItem[];
  colleges: CollegeRow[];
  initialMasterBranches: MasterBranchRow[];
  initialBranches: BranchRow[];
  semesters: SemesterRow[];
  initialSubjects: SubjectRow[];
}) {
  const router = useRouter();
  const isSuperAdmin = currentAdmin.role === 'super_admin';
  const {
    mode,
    accent,
    animatedDarkBg,
    setMode,
    setAccent,
    setAnimatedDarkBg,
  } = useThemePreferences();

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Session sign out
  const [signingOut, setSigningOut] = useState(false);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // Platform settings state
  const [platformConfig, setPlatformConfig] =
    useState<PlatformSettingsRecord>(initialSettings);
  const [savingSettings, setSavingSettings] = useState(false);

  // Catalog state
  const [masterBranches, setMasterBranches] = useState<MasterBranchRow[]>(initialMasterBranches);
  const [branches, setBranches] = useState<BranchRow[]>(initialBranches);
  const [subjects, setSubjects] = useState<SubjectRow[]>(initialSubjects);
  const defaultCollegeId = colleges[0]?.id ?? initialBranches[0]?.college_id ?? '';

  const [newBranchCode, setNewBranchCode] = useState('');
  const [newBranchShort, setNewBranchShort] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [savingCatalog, setSavingCatalog] = useState(false);

  const [newSubjBranchId, setNewSubjBranchId] = useState(
    initialBranches[0]?.id ?? ''
  );
  const [newSubjSemId, setNewSubjSemId] = useState(
    String(semesters[0]?.id ?? 1)
  );
  const [newSubjCode, setNewSubjCode] = useState('');
  const [newSubjName, setNewSubjName] = useState('');
  const [branchSearch, setBranchSearch] = useState('');

  const collegeNameById = useMemo(
    () => new Map(colleges.map((c) => [c.id, c.short_name || c.name])),
    [colleges]
  );
  const displayMasterBranches = useMemo<MasterBranchRow[]>(() => {
    if (masterBranches.length > 0) return masterBranches;
    return deduplicateBranches(
      branches.map((b) => ({
        id: b.id,
        name: b.name,
        shortName: b.short_name,
        code: b.code,
        collegeId: b.college_id,
      })),
    ).map((d, idx) => ({
      id: d.id,
      code: d.code,
      name: d.name,
      short_name: d.shortName,
      default_semesters: 8,
      is_active: true,
      display_order: idx + 1,
    }));
  }, [masterBranches, branches]);

  const collegeCountByMasterId = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of branches) {
      if (!b.is_active || !b.master_branch_id) continue;
      map.set(b.master_branch_id, (map.get(b.master_branch_id) ?? 0) + 1);
    }
    return map;
  }, [branches]);

  const canonicalBranchCount = displayMasterBranches.length;
  const filteredMasterBranches = useMemo(() => {
    const q = branchSearch.trim().toLowerCase();
    if (!q) return displayMasterBranches;
    return displayMasterBranches.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.short_name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q),
    );
  }, [displayMasterBranches, branchSearch]);

  // Staff & role assignment state (Super Admin only)
  const [staff, setStaff] = useState<StaffMemberItem[]>(initialStaff);
  const [userSearch, setUserSearch] = useState('');
  const [searchResults, setSearchResults] = useState<AdminStudentListItem[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [roleTarget, setRoleTarget] = useState<{
    id: string;
    fullName: string;
    currentRole: UserRole;
    adminUsername: string | null;
  } | null>(null);
  const [nextRole, setNextRole] = useState<UserRole>('moderator');
  const [nextAdminUsername, setNextAdminUsername] = useState('');
  const [roleReason, setRoleReason] = useState('');
  const [confirmRoleOpen, setConfirmRoleOpen] = useState(false);
  const [savingRole, setSavingRole] = useState(false);

  const refreshBundle = async () => {
    const res = await fetch('/api/admin/settings', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as {
        settings: PlatformSettingsRecord;
        staff: StaffMemberItem[];
        masterBranches?: MasterBranchRow[];
        branches: BranchRow[];
        subjects: SubjectRow[];
      };
      setPlatformConfig(json.settings);
      setStaff(json.staff);
      if (Array.isArray(json.masterBranches)) setMasterBranches(json.masterBranches);
      setBranches(json.branches);
      setSubjects(json.subjects);
    }
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      notifyAuthSessionUpdated();
      router.push('/admin/login');
      router.refresh();
    }
  };

  const handlePasswordChange = async (event: React.FormEvent) => {
    event.preventDefault();
    setChangingPassword(true);
    try {
      const res = await fetch('/api/admin/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setToast({
          type: 'err',
          text: data.error || 'Could not update password.',
        });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setToast({
        type: 'ok',
        text: data.message || 'Password updated cleanly.',
      });
    } catch {
      setToast({ type: 'err', text: 'Network error changing password.' });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSavePlatformSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          allowRegistrations: platformConfig.allowRegistrations,
          allowCrossBranchDiscussions:
            platformConfig.allowCrossBranchDiscussions,
          requireResourceApproval: platformConfig.requireResourceApproval,
          maxUploadMb: Number(platformConfig.maxUploadMb),
          platformNotice: platformConfig.platformNotice.trim(),
          emailAlertsEnabled: platformConfig.emailAlertsEnabled,
          alertOnBugReport: platformConfig.alertOnBugReport,
          alertOnPendingResource: platformConfig.alertOnPendingResource,
          alertOnSecurityIncident: platformConfig.alertOnSecurityIncident,
          alertOnAccountSuspension: platformConfig.alertOnAccountSuspension,
          alertOnUnauthorizedAccess: platformConfig.alertOnUnauthorizedAccess,
          alertOnPlatformError: platformConfig.alertOnPlatformError,
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setToast({
          type: 'err',
          text: data.error || 'Failed to save platform configuration.',
        });
        return;
      }
      setToast({
        type: 'ok',
        text: data.message || 'Platform settings updated.',
      });
    } catch {
      setToast({ type: 'err', text: 'Network error saving settings.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddBranch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isSuperAdmin) {
      setToast({ type: 'err', text: 'Super Admin role is required to add branches.' });
      return;
    }
    setSavingCatalog(true);
    try {
      const res = await fetch('/api/admin/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: newBranchCode.trim(),
          shortName: newBranchShort.trim(),
          name: newBranchName.trim(),
          defaultSemesters: 8,
          isActive: true,
          applyToAllColleges: false,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setToast({ type: 'err', text: data.error || 'Could not add master branch.' });
        return;
      }
      setNewBranchCode('');
      setNewBranchShort('');
      setNewBranchName('');
      await refreshBundle();
      setToast({ type: 'ok', text: data.message || 'Master branch added.' });
    } catch {
      setToast({ type: 'err', text: 'Network error while adding branch.' });
    } finally {
      setSavingCatalog(false);
    }
  };

  const toggleMasterBranchActive = async (branch: MasterBranchRow) => {
    if (!isSuperAdmin) {
      setToast({ type: 'err', text: 'Super Admin role is required to update branches.' });
      return;
    }
    setSavingCatalog(true);
    try {
      const res = await fetch('/api/admin/branches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle_master_active',
          id: branch.id,
          isActive: !branch.is_active,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setToast({ type: 'err', text: data.error || 'Could not update branch status.' });
        return;
      }
      setMasterBranches((prev) =>
        prev.map((b) =>
          b.id === branch.id ? { ...b, is_active: !branch.is_active } : b
        )
      );
      setToast({ type: 'ok', text: data.message || `${branch.short_name} status updated.` });
    } catch {
      setToast({ type: 'err', text: 'Network error while updating branch status.' });
    } finally {
      setSavingCatalog(false);
    }
  };

  const handleAddSubject = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isSuperAdmin) {
      setToast({ type: 'err', text: 'Super Admin role is required to add subjects.' });
      return;
    }
    const selectedBranch = branches.find((b) => b.id === newSubjBranchId);
    const targetCollegeId = selectedBranch?.college_id || defaultCollegeId;
    if (!targetCollegeId || !newSubjBranchId) return;
    setSavingCatalog(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'subject',
          collegeId: targetCollegeId,
          branchId: newSubjBranchId,
          semesterId: Number(newSubjSemId),
          code: newSubjCode.trim(),
          name: newSubjName.trim(),
          isActive: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setToast({ type: 'err', text: data.error || 'Could not add subject.' });
        return;
      }
      setNewSubjCode('');
      setNewSubjName('');
      await refreshBundle();
      setToast({ type: 'ok', text: data.message || 'Subject saved.' });
    } catch {
      setToast({ type: 'err', text: 'Network error while adding subject.' });
    } finally {
      setSavingCatalog(false);
    }
  };

  const handleSearchUsers = async (event: React.FormEvent) => {
    event.preventDefault();
    setSearchingUsers(true);
    try {
      const params = new URLSearchParams();
      if (userSearch.trim()) params.set('q', userSearch.trim());
      const res = await fetch(`/api/admin/students?${params.toString()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = (await res.json()) as {
          students: AdminStudentListItem[];
        };
        setSearchResults(json.students.slice(0, 10));
      }
    } finally {
      setSearchingUsers(false);
    }
  };

  const selectRoleTarget = (target: {
    id: string;
    fullName: string;
    currentRole: UserRole;
    adminUsername: string | null;
  }) => {
    setRoleTarget(target);
    setNextRole(target.currentRole);
    setNextAdminUsername(target.adminUsername ?? '');
    setRoleReason('');
  };

  const handleRoleUpdate = async () => {
    if (!roleTarget) return;
    if (roleReason.trim().length < 5) {
      setToast({
        type: 'err',
        text: 'Record an audit reason (minimum 5 characters).',
      });
      return;
    }

    setSavingRole(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: roleTarget.id,
          role: nextRole,
          adminUsername:
            nextRole === 'admin' || nextRole === 'super_admin'
              ? nextAdminUsername.trim() || null
              : null,
          reason: roleReason.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setToast({
          type: 'err',
          text: data.error || 'Role assignment failed.',
        });
        return;
      }
      await refreshBundle();
      setConfirmRoleOpen(false);
      setRoleTarget(null);
      setToast({
        type: 'ok',
        text: data.message || 'Account role updated cleanly.',
      });
    } catch {
      setToast({ type: 'err', text: 'Network error updating role.' });
    } finally {
      setSavingRole(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
            Configuration & Security
          </p>
          <h2 className="font-serif text-2xl font-normal text-[var(--text-primary)]">
            Admin Settings & Governance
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

      {/* Admin Profile, Session & Appearance */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="liquid-panel p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <UserCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h3 className="font-serif text-xl font-normal text-[var(--text-primary)]">
                Administrator Profile & Session
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
              {isSuperAdmin ? <Crown className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
              {currentAdmin.role.replace('_', ' ')}
            </span>
          </div>

          <dl className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
              <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Name
              </dt>
              <dd className="mt-1 font-semibold text-[var(--text-primary)]">
                {currentAdmin.fullName}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
              <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Admin Handle
              </dt>
              <dd className="mt-1 font-mono font-semibold text-[var(--text-primary)]">
                {currentAdmin.adminUsername ?? 'Not set'}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
              <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Auth Email
              </dt>
              <dd className="mt-1 font-medium text-[var(--text-primary)]">
                {currentAdmin.email ?? 'Managed internally'}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
              <dt className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Institution
              </dt>
              <dd className="mt-1 font-medium text-[var(--text-primary)]">
                {currentAdmin.collegeName}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-[11px] text-[var(--text-secondary)]">
              Session verified via HTTP-only Supabase Auth cookies.
            </p>
            <LiquidButton
              type="button"
              variant="destructive"
              size="sm"
              loading={signingOut}
              onClick={handleLogout}
              className="rounded-full"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>End Admin Session</span>
            </LiquidButton>
          </div>
        </section>

        {/* Change Password */}
        <form
          onSubmit={handlePasswordChange}
          className="liquid-panel p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h3 className="font-serif text-xl font-normal text-[var(--text-primary)]">
                Change Password
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowPasswords((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
            >
              {showPasswords ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hide</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Show</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                Current Password
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className="liquid-input px-3 py-2 text-xs"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                  New Password (10+ chars)
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  minLength={10}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  className="liquid-input px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                  Confirm New Password
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  minLength={10}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  className="liquid-input px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-[var(--text-muted)]">
              Requires uppercase, lowercase, and numeric character.
            </span>
            <LiquidButton
              type="submit"
              variant="primary"
              size="sm"
              loading={changingPassword}
              className="rounded-full"
            >
              {changingPassword ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              <span>Update Password</span>
            </LiquidButton>
          </div>
        </form>
      </div>

      {/* Theme & Visual Preferences + Platform Configuration */}
      <div className="grid gap-5 lg:grid-cols-5">
        <section className="liquid-panel p-6 space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2.5">
            <Palette className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h3 className="font-serif text-xl font-normal text-[var(--text-primary)]">
              Theme Settings
            </h3>
          </div>

          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                Color Mode
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['light', 'dark', 'system'] as ThemeMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={cn(
                      'rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition-all',
                      mode === m
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]'
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                Accent Palette
              </p>
              <div className="grid grid-cols-2 gap-2">
                {ACCENTS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAccent(item.id)}
                    className={cn(
                      'flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-all',
                      accent === item.id
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]'
                    )}
                  >
                    <span className={cn('h-2.5 w-2.5 rounded-full', item.dot)} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 py-2.5 text-xs">
              <span className="font-medium text-[var(--text-primary)]">
                Animated Liquid Wave Backdrop
              </span>
              <input
                type="checkbox"
                checked={animatedDarkBg}
                onChange={(e) => setAnimatedDarkBg(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
          </div>
        </section>

        {/* Global Platform Controls */}
        <form
          onSubmit={handleSavePlatformSettings}
          className="liquid-panel p-6 space-y-4 lg:col-span-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Sliders className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h3 className="font-serif text-xl font-normal text-[var(--text-primary)]">
                Platform Configuration
              </h3>
            </div>
            {!isSuperAdmin && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Super Admin Required
              </span>
            )}
          </div>

          <fieldset disabled={!isSuperAdmin} className="space-y-4 disabled:opacity-75">

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-xs">
              <input
                type="checkbox"
                checked={platformConfig.allowRegistrations}
                onChange={(e) =>
                  setPlatformConfig((prev) => ({
                    ...prev,
                    allowRegistrations: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                <strong className="block text-[var(--text-primary)]">
                  Student Registrations Open
                </strong>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Allow new student onboarding and college cohort verification.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-xs">
              <input
                type="checkbox"
                checked={platformConfig.allowCrossBranchDiscussions}
                onChange={(e) =>
                  setPlatformConfig((prev) => ({
                    ...prev,
                    allowCrossBranchDiscussions: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                <strong className="block text-[var(--text-primary)]">
                  Cross-Branch Discussions
                </strong>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Permit shared multi-branch Q&A threads in the community hub.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-xs">
              <input
                type="checkbox"
                checked={platformConfig.requireResourceApproval}
                onChange={(e) =>
                  setPlatformConfig((prev) => ({
                    ...prev,
                    requireResourceApproval: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                <strong className="block text-[var(--text-primary)]">
                  Moderation Queue Required
                </strong>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Hold new student uploads in pending state until verified.
                </span>
              </span>
            </label>

            <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Max Resource Upload (MB)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={platformConfig.maxUploadMb}
                onChange={(e) =>
                  setPlatformConfig((prev) => ({
                    ...prev,
                    maxUploadMb: Number(e.target.value) || 25,
                  }))
                }
                className="liquid-input mt-1.5 px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
              Global System Notice Banner (Optional)
            </label>
            <input
              type="text"
              maxLength={500}
              value={platformConfig.platformNotice}
              onChange={(e) =>
                setPlatformConfig((prev) => ({
                  ...prev,
                  platformNotice: e.target.value,
                }))
              }
              placeholder="Optional maintenance or exam schedule note shown to administrators..."
              className="liquid-input px-3 py-2 text-xs"
            />
          </div>

          <div className="space-y-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Admin Email Alerts ({emailAlertState?.recipient ?? 'Shivanshusoni67@gmail.com'})
                </span>
              </div>
              <span
                className={cn(
                  'rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase',
                  emailAlertState?.configured
                    ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300',
                )}
              >
                {emailAlertState?.configured ? 'Resend Connected' : 'RESEND_API_KEY Not Set'}
              </span>
            </div>

            {!emailAlertState?.configured && (
              <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Add server-only <code className="font-mono">RESEND_API_KEY</code> in{' '}
                <code className="font-mono">.env.local</code> to deliver real emails to{' '}
                <strong className="text-[var(--text-primary)]">
                  {emailAlertState?.recipient ?? 'Shivanshusoni67@gmail.com'}
                </strong>
                . Toggles below control which alert triggers dispatch once configured.
              </p>
            )}

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]">
              <span>Master Email Alert Switch</span>
              <input
                type="checkbox"
                checked={platformConfig.emailAlertsEnabled}
                onChange={(e) =>
                  setPlatformConfig((prev) => ({
                    ...prev,
                    emailAlertsEnabled: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>

            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  { key: 'alertOnBugReport', label: 'New Bug Reports' },
                  { key: 'alertOnPendingResource', label: 'New Resource Uploads' },
                  { key: 'alertOnSecurityIncident', label: 'Security Incidents & Brute Force' },
                  { key: 'alertOnUnauthorizedAccess', label: 'Repeated Blocked Download Probes' },
                  { key: 'alertOnAccountSuspension', label: 'Student Account Suspensions' },
                  { key: 'alertOnPlatformError', label: 'Critical Platform Errors' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--glass-stroke)] px-3 py-2 text-[11px] text-[var(--text-secondary)]"
                >
                  <input
                    type="checkbox"
                    disabled={!platformConfig.emailAlertsEnabled}
                    checked={platformConfig[item.key]}
                    onChange={(e) =>
                      setPlatformConfig((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="h-3.5 w-3.5 accent-[var(--accent)]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <LiquidButton
              type="submit"
              variant="primary"
              size="sm"
              loading={savingSettings}
              disabled={!isSuperAdmin}
              className="rounded-full"
            >
              {savingSettings ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Settings className="h-3.5 w-3.5" />
              )}
              <span>Save Platform Configuration</span>
            </LiquidButton>
          </div>
          </fieldset>
        </form>
      </div>

      {/* Role-Based Access & Administrator Management (Super Admin Only) */}
      <section className="liquid-panel p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h3 className="font-serif text-xl font-normal text-[var(--text-primary)]">
                Admin Role Management & RBAC Security
              </h3>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Manage staff privileges across `super_admin`, `admin`, and `moderator` roles.
            </p>
          </div>

          {!isSuperAdmin && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Super Admin Required to Modify Roles
            </span>
          )}
        </div>

        {/* Current Staff Directory */}
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {staff.map((member) => (
            <div
              key={member.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {member.fullName}
                </p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  {member.adminUsername ? `@${member.adminUsername} · ` : ''}
                  {member.branchName}
                </p>
                <span className="mt-1.5 inline-block rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                  {member.role.replace('_', ' ')}
                </span>
              </div>

              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() =>
                    selectRoleTarget({
                      id: member.id,
                      fullName: member.fullName,
                      currentRole: member.role,
                      adminUsername: member.adminUsername,
                    })
                  }
                  className="shrink-0 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                >
                  Change Role
                </button>
              )}
            </div>
          ))}
        </div>

        {/* User lookup to promote/demote (Super Admin only) */}
        {isSuperAdmin && (
          <div className="border-t border-[var(--glass-stroke)] pt-5 space-y-4">
            <form onSubmit={handleSearchUsers} className="flex flex-wrap gap-2">
              <div className="relative min-w-0 flex-1 sm:min-w-[220px]">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search registered student by name or branch to assign moderator/admin role..."
                  className="liquid-input py-2 pl-9 pr-3 text-xs"
                />
              </div>
              <LiquidButton
                type="submit"
                variant="secondary"
                size="sm"
                loading={searchingUsers}
                className="rounded-full"
              >
                Search Accounts
              </LiquidButton>
            </form>

            {searchResults.length > 0 && (
              <div className="grid gap-2 md:grid-cols-2">
                {searchResults.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--text-primary)]">
                        {u.fullName}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {u.branchName} · Role: {u.role.replace('_', ' ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        selectRoleTarget({
                          id: u.id,
                          fullName: u.fullName,
                          currentRole: u.role,
                          adminUsername: u.adminUsername,
                        })
                      }
                      className="shrink-0 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent)]"
                    >
                      Select
                    </button>
                  </div>
                ))}
              </div>
            )}

            {roleTarget && (
              <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--glass-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Updating Role for: {roleTarget.fullName} (current:{' '}
                    {roleTarget.currentRole.replace('_', ' ')})
                  </p>
                  <button
                    type="button"
                    onClick={() => setRoleTarget(null)}
                    aria-label="Cancel role edit"
                  >
                    <X className="h-4 w-4 text-[var(--text-muted)]" />
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                      Target Role
                    </label>
                    <select
                      value={nextRole}
                      onChange={(e) => setNextRole(e.target.value as UserRole)}
                      className="liquid-input px-3 py-2 text-xs"
                    >
                      <option value="student">Student</option>
                      <option value="moderator">Moderator</option>
                      <option value="admin">Admin</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
                  </div>

                  {(nextRole === 'admin' || nextRole === 'super_admin') && (
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                        Admin Portal Username
                      </label>
                      <input
                        type="text"
                        value={nextAdminUsername}
                        onChange={(e) => setNextAdminUsername(e.target.value)}
                        placeholder="e.g., MOD_LEAD"
                        className="liquid-input px-3 py-2 font-mono text-xs uppercase"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                    Audit Reason *
                  </label>
                  <input
                    type="text"
                    value={roleReason}
                    onChange={(e) => setRoleReason(e.target.value)}
                    placeholder="Document authorization reason (e.g., Appointed branch moderator)..."
                    className="liquid-input px-3 py-2 text-xs"
                  />
                </div>

                <div className="flex justify-end">
                  <LiquidButton
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setConfirmRoleOpen(true)}
                    className="rounded-full"
                  >
                    Review & Apply Role
                  </LiquidButton>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Academic Catalog Configuration (Branches & Subjects) */}
      <section className="liquid-panel p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <GraduationCap
              className="h-4 w-4 text-[var(--accent)]"
              aria-hidden="true"
            />
            <h3 className="font-serif text-xl font-normal text-[var(--text-primary)]">
              Academic Branches &amp; Subjects ({canonicalBranchCount} distinct ·{' '}
              {branches.length} college mappings · {subjects.length} subjects)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/branches"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent)] hover:opacity-90"
            >
              <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Manage College Availability</span>
            </Link>
            {!isSuperAdmin && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Super Admin Required to Edit
              </span>
            )}
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Unique Master Branches List & Quick Add */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Master Branches ({filteredMasterBranches.length} unique)
              </p>
            </div>
            <input
              type="search"
              value={branchSearch}
              onChange={(e) => setBranchSearch(e.target.value)}
              placeholder="Filter master branches by name or code..."
              className="liquid-input px-3 py-1.5 text-xs"
            />
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {filteredMasterBranches.map((branch) => {
                const offeredCount = collegeCountByMasterId.get(branch.id) ?? 0;
                return (
                  <div
                    key={branch.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--text-primary)]">
                        {branch.name}{' '}
                        <span className="font-mono text-[10px] text-[var(--accent)]">
                          ({branch.code})
                        </span>
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        Short: {branch.short_name} · Offered in {offeredCount}/{colleges.length}{' '}
                        colleges
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingCatalog || !isSuperAdmin || masterBranches.length === 0}
                      onClick={() => toggleMasterBranchActive(branch)}
                      className={cn(
                        'shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold disabled:opacity-60',
                        branch.is_active
                          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'border-[var(--glass-stroke)] bg-[var(--glass-surface)] text-[var(--text-muted)]'
                      )}
                    >
                      {branch.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleAddBranch}
              className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 space-y-2"
            >
              <p className="text-[11px] font-semibold text-[var(--text-primary)]">
                Add Academic Branch
              </p>
              <fieldset disabled={!isSuperAdmin} className="space-y-2 disabled:opacity-65">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={newBranchCode}
                    onChange={(e) => setNewBranchCode(e.target.value)}
                    placeholder="Code (e.g. CSE-DS)"
                    className="liquid-input px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={newBranchShort}
                    onChange={(e) => setNewBranchShort(e.target.value)}
                    placeholder="Short (e.g. CSE DS)"
                    className="liquid-input px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    placeholder="Full branch title..."
                    className="liquid-input flex-1 px-2.5 py-1.5 text-xs"
                  />
                  <LiquidButton
                    type="submit"
                    variant="secondary"
                    size="sm"
                    loading={savingCatalog}
                    disabled={!isSuperAdmin}
                    className="rounded-full shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </LiquidButton>
                </div>
              </fieldset>
            </form>
          </div>

          {/* Subjects Add */}
          <div className="space-y-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Subjects Catalog ({subjects.length})
            </p>
            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {subjects.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-xs text-[var(--text-secondary)]">
                  No structured subjects registered yet. Resources currently store free-text
                  subject names; add syllabus subjects below to populate the catalog.
                </div>
              ) : (
                subjects.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <BookOpen
                        className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {sub.code} — {sub.name}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                      Sem {sub.semester_id}
                    </span>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleAddSubject}
              className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 space-y-2"
            >
              <p className="text-[11px] font-semibold text-[var(--text-primary)]">
                Add Academic Subject
              </p>
              <fieldset disabled={!isSuperAdmin} className="space-y-2 disabled:opacity-65">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newSubjBranchId}
                    onChange={(e) => setNewSubjBranchId(e.target.value)}
                    className="liquid-input px-2.5 py-1.5 text-xs"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.short_name} — {collegeNameById.get(b.college_id) ?? 'College'}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newSubjSemId}
                    onChange={(e) => setNewSubjSemId(e.target.value)}
                    className="liquid-input px-2.5 py-1.5 text-xs"
                  >
                    {semesters.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={newSubjCode}
                    onChange={(e) => setNewSubjCode(e.target.value)}
                    placeholder="Code (CS501)"
                    className="liquid-input w-28 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={newSubjName}
                    onChange={(e) => setNewSubjName(e.target.value)}
                    placeholder="Subject title..."
                    className="liquid-input flex-1 px-2.5 py-1.5 text-xs"
                  />
                  <LiquidButton
                    type="submit"
                    variant="secondary"
                    size="sm"
                    loading={savingCatalog}
                    disabled={!isSuperAdmin}
                    className="rounded-full shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </LiquidButton>
                </div>
              </fieldset>
            </form>
          </div>
        </div>
      </section>

      <AdminConfirmModal
        open={confirmRoleOpen}
        title={`Confirm Role Change for ${roleTarget?.fullName ?? ''}`}
        description={`Assign role "${nextRole.replace('_', ' ')}"${
          nextAdminUsername ? ` with admin username "${nextAdminUsername.toUpperCase()}"` : ''
        }? This immediately alters platform permissions and writes an immutable audit log entry.`}
        confirmLabel="Confirm Role Assignment"
        destructive={nextRole === 'student'}
        busy={savingRole}
        onCancel={() => !savingRole && setConfirmRoleOpen(false)}
        onConfirm={handleRoleUpdate}
      />
    </div>
  );
}
