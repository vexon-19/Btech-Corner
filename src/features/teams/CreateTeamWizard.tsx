'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Fingerprint,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { deduplicateBranches } from '@/lib/branch-utils';
import { PROJECT_CATEGORIES, normalizeTeamUsername } from '@/lib/validations/teams';
import { cn } from '@/lib/utils';
import type { AcademicCatalog, AuthenticatedContext } from '@/types/auth';

const STEPS = [
  { id: 1, title: 'Basic Info', icon: Users },
  { id: 2, title: 'Team Leader', icon: UserCheck },
  { id: 3, title: 'Team Identity', icon: Fingerprint },
  { id: 4, title: 'Settings & Launch', icon: ShieldCheck },
] as const;

export function CreateTeamWizard({
  authContext,
  catalog,
}: {
  authContext: AuthenticatedContext;
  catalog: AcademicCatalog;
}) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1
  const [name, setName] = useState('');
  const [usernameRaw, setUsernameRaw] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [description, setDescription] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [projectCategory, setProjectCategory] = useState<string>(PROJECT_CATEGORIES[0]);
  const [requiredSkills, setRequiredSkills] = useState<string[]>(['React', 'TypeScript', 'Supabase']);
  const [skillDraft, setSkillDraft] = useState('');
  const collegeId = authContext.college.id;
  const [branchId, setBranchId] = useState(authContext.branch.id);
  const [maxMembers, setMaxMembers] = useState(5);

  // Step 2 (pre-populated from logged-in profile)
  const [leaderUsername, setLeaderUsername] = useState(
    normalizeTeamUsername(authContext.profile.fullName.split(' ')[0] || 'leader'),
  );
  const [leaderSkills, setLeaderSkills] = useState<string[]>(['Full-Stack Development', 'Problem Solving']);
  const [leaderSkillDraft, setLeaderSkillDraft] = useState('');

  // Step 4
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [joinMode, setJoinMode] = useState<'open' | 'approval' | 'invite_only'>('approval');
  const [allowJoinRequests, setAllowJoinRequests] = useState(true);

  // Uniqueness check
  const normalizedUsername = useMemo(() => normalizeTeamUsername(usernameRaw), [usernameRaw]);
  const [usernameCheckResult, setUsernameCheckResult] = useState<{
    username: string;
    available: boolean | null;
    error?: string;
  } | null>(null);

  const usernameStatus = useMemo(() => {
    if (!normalizedUsername || normalizedUsername.length < 4) {
      return { checking: false, available: null as boolean | null, error: undefined };
    }
    if (!usernameCheckResult || usernameCheckResult.username !== normalizedUsername) {
      return { checking: true, available: null as boolean | null, error: undefined };
    }
    return {
      checking: false,
      available: usernameCheckResult.available,
      error: usernameCheckResult.error,
    };
  }, [normalizedUsername, usernameCheckResult]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!normalizedUsername || normalizedUsername.length < 4) {
      return;
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/teams?checkUsername=${encodeURIComponent(normalizedUsername)}`,
          { cache: 'no-store' },
        );
        const json = (await res.json()) as {
          valid?: boolean;
          available?: boolean;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setUsernameCheckResult({
            username: normalizedUsername,
            available: false,
            error: json.error,
          });
          return;
        }
        setUsernameCheckResult({
          username: normalizedUsername,
          available: Boolean(json.valid && json.available),
          error: json.valid === false ? json.error : undefined,
        });
      } catch {
        if (!cancelled) {
          setUsernameCheckResult({ username: normalizedUsername, available: null });
        }
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [normalizedUsername]);

  const availableBranches = useMemo(
    () =>
      deduplicateBranches(catalog.branches, {
        collegeId: collegeId || undefined,
        preferredCollegeId: authContext.college.id || undefined,
      }),
    [catalog.branches, collegeId, authContext.college.id],
  );

  const selectedBranchName =
    availableBranches.find((b) => b.id === branchId)?.name ?? authContext.branch.name;

  const canAdvanceStep1 =
    name.trim().length >= 3 &&
    normalizedUsername.length >= 4 &&
    usernameStatus.available === true &&
    description.trim().length >= 15 &&
    projectTitle.trim().length >= 3;

  const addSkill = (
    draft: string,
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    clearDraft: () => void,
  ) => {
    const clean = draft.trim().slice(0, 36);
    if (!clean) return;
    if (!list.some((s) => s.toLowerCase() === clean.toLowerCase()) && list.length < 15) {
      setList([...list, clean]);
    }
    clearDraft();
  };

  const handleCreateTeam = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('username', normalizedUsername);
      formData.append('description', description);
      formData.append('projectTitle', projectTitle);
      formData.append('projectCategory', projectCategory);
      formData.append('requiredSkills', requiredSkills.join(','));
      formData.append('collegeId', collegeId);
      formData.append('branchId', branchId);
      formData.append('departmentName', selectedBranchName);
      formData.append('leaderUsername', leaderUsername);
      formData.append('leaderSkills', leaderSkills.join(','));
      formData.append('visibility', visibility);
      formData.append('joinMode', joinMode);
      formData.append('allowJoinRequests', String(allowJoinRequests));
      formData.append('maxMembers', String(maxMembers));
      if (logoFile) formData.append('logo', logoFile);

      const res = await fetch('/api/teams', { method: 'POST', body: formData });
      const json = (await res.json()) as {
        success?: boolean;
        workspacePath?: string;
        error?: string;
      };

      if (!res.ok || !json.success) {
        setErrorMsg(json.error || 'Could not create team.');
        return;
      }

      router.push(json.workspacePath || '/teams');
      router.refresh();
    } catch {
      setErrorMsg('Network error creating team.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="liquid-panel p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--accent)]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>4-Step Team Creation</span>
          </span>
          <h2 className="mt-2 font-serif text-2xl font-medium text-[var(--text-primary)]">
            Launch a Collaborative Engineering Team
          </h2>
        </div>

        {/* Step Indicator */}
        <div className="flex flex-wrap items-center gap-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id < step) setStep(s.id);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : done
                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-muted)]',
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{s.id}. {s.title}</span>
                <span className="sm:hidden">{s.id}</span>
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/35 bg-red-500/12 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300"
        >
          {errorMsg}
        </div>
      )}

      {/* STEP 1: BASIC INFORMATION */}
      {step === 1 && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
              Team Name *
            </label>
            <input
              value={name}
              onChange={(e) => {
                const next = e.target.value;
                setName(next);
                if (!usernameRaw) {
                  setUsernameRaw(normalizeTeamUsername(next));
                }
              }}
              placeholder="e.g., CyberGuard Collective"
              className="liquid-input h-11 px-3.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
              Unique Team Username (starts with @) *
            </label>
            <input
              value={usernameRaw}
              onChange={(e) => setUsernameRaw(e.target.value)}
              placeholder="@cyberguard"
              className="liquid-input h-11 px-3.5 font-mono text-sm"
            />
            {normalizedUsername && (
              <p
                className={cn(
                  'mt-1.5 text-[11px] font-medium',
                  usernameStatus.checking
                    ? 'text-[var(--text-muted)]'
                    : usernameStatus.available
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-red-600 dark:text-red-400',
                )}
              >
                {usernameStatus.checking
                  ? `Checking availability for ${normalizedUsername}...`
                  : usernameStatus.available
                    ? `${normalizedUsername} is available!`
                    : usernameStatus.error || `${normalizedUsername} is already taken.`}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
              Project Title *
            </label>
            <input
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              placeholder="e.g., Zero-Trust Campus WiFi Analyzer"
              className="liquid-input h-11 px-3.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
              Project Category *
            </label>
            <select
              value={projectCategory}
              onChange={(e) => setProjectCategory(e.target.value)}
              className="liquid-input h-11 px-3 text-sm"
            >
              {PROJECT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
              Team Description * (min 15 chars)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what your team is building, sprint goals, and what kind of teammates you want to collaborate with..."
              className="liquid-input p-3.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
              Your Registered College
            </label>
            <div className="liquid-input flex h-11 items-center px-3.5 text-sm text-[var(--text-primary)]">
              <span className="truncate">
                {authContext.profile.collegeNameRaw || authContext.college.name}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              Automatically loaded from your student profile.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
              Department / Branch
            </label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="liquid-input h-11 px-3 text-sm"
            >
              {availableBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
              Maximum Team Size (2–25)
            </label>
            <input
              type="number"
              min={2}
              max={25}
              value={maxMembers}
              onChange={(e) => setMaxMembers(Math.max(2, Math.min(25, Number(e.target.value) || 5)))}
              className="liquid-input h-11 px-3.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <ImagePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Team Logo (Optional PNG/JPEG/WEBP)</span>
            </label>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
              className="liquid-input h-11 p-2 text-xs text-[var(--text-secondary)] file:mr-3 file:rounded-full file:border file:border-[var(--accent-border)] file:bg-[var(--accent-soft)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[var(--accent)]"
            />
          </div>

          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              Required Skills
            </label>
            <div className="flex gap-2">
              <input
                value={skillDraft}
                onChange={(e) => setSkillDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSkill(skillDraft, requiredSkills, setRequiredSkills, () => setSkillDraft(''));
                  }
                }}
                placeholder="Add skill needed (e.g., UI Design, Node.js, ML)"
                className="liquid-input h-10 flex-1 px-3 text-xs"
              />
              <LiquidButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  addSkill(skillDraft, requiredSkills, setRequiredSkills, () => setSkillDraft(''))
                }
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </LiquidButton>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {requiredSkills.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)]"
                >
                  <span>{s}</span>
                  <button
                    type="button"
                    onClick={() => setRequiredSkills((p) => p.filter((x) => x !== s))}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="md:col-span-2 flex justify-end pt-2">
            <LiquidButton
              type="button"
              variant="primary"
              disabled={!canAdvanceStep1}
              onClick={() => setStep(2)}
            >
              <span>Next: Team Leader</span>
              <ArrowRight className="h-4 w-4" />
            </LiquidButton>
          </div>
        </div>
      )}

      {/* STEP 2: TEAM LEADER */}
      {step === 2 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-5">
            <UserAvatar
              name={authContext.profile.fullName}
              avatarUrl={authContext.profile.avatarUrl}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--accent)]">
                Auto-Loaded Verified Leader Profile
              </p>
              <h3 className="mt-0.5 font-serif text-xl font-medium text-[var(--text-primary)]">
                {authContext.profile.fullName}
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                {authContext.college.shortName} · {authContext.branch.name} · Year{' '}
                {authContext.profile.academicYear} ({authContext.semester.label})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
                Leader Display Username
              </label>
              <input
                value={leaderUsername}
                onChange={(e) => setLeaderUsername(e.target.value)}
                placeholder="@yourhandle"
                className="liquid-input h-11 px-3.5 font-mono text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
                Add Leader Skills
              </label>
              <div className="flex gap-2">
                <input
                  value={leaderSkillDraft}
                  onChange={(e) => setLeaderSkillDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSkill(leaderSkillDraft, leaderSkills, setLeaderSkills, () =>
                        setLeaderSkillDraft(''),
                      );
                    }
                  }}
                  placeholder="e.g., System Design, React"
                  className="liquid-input h-11 flex-1 px-3 text-sm"
                />
                <LiquidButton
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    addSkill(leaderSkillDraft, leaderSkills, setLeaderSkills, () =>
                      setLeaderSkillDraft(''),
                    )
                  }
                >
                  Add
                </LiquidButton>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {leaderSkills.map((sk) => (
              <span
                key={sk}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-medium text-[var(--accent)]"
              >
                <span>{sk}</span>
                <button
                  type="button"
                  onClick={() => setLeaderSkills((prev) => prev.filter((x) => x !== sk))}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex justify-between pt-2">
            <LiquidButton type="button" variant="secondary" onClick={() => setStep(1)}>
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </LiquidButton>
            <LiquidButton type="button" variant="primary" onClick={() => setStep(3)}>
              <span>Next: Team Identity</span>
              <ArrowRight className="h-4 w-4" />
            </LiquidButton>
          </div>
        </div>
      )}

      {/* STEP 3: UNIQUE TEAM IDENTITY */}
      {step === 3 && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-5">
            <p className="font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--accent)]">
              Unique Identity &amp; Invitation Provisioning
            </p>
            <h3 className="mt-1 font-serif text-xl font-medium text-[var(--text-primary)]">
              Verified Uniqueness Ready
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Upon launch, the server cryptographically generates your unique Team ID, permanent team handle, and secure invitation code + share URL.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5">
                <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Verified Team Handle
                </span>
                <p className="mt-1 flex items-center gap-1.5 font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{normalizedUsername}</span>
                </p>
              </div>
              <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5">
                <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Generated Team ID Pattern
                </span>
                <p className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
                  BTC-TM-XXXXXX (Auto-Generated)
                </p>
              </div>
              <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5">
                <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Cryptographic Invitation Code
                </span>
                <p className="mt-1 flex items-center gap-1.5 font-mono text-xs text-[var(--text-primary)]">
                  <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>10-char high-entropy invite token</span>
                </p>
              </div>
              <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5">
                <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Shareable Invitation URL
                </span>
                <p className="mt-1 font-mono text-xs text-[var(--accent)]">
                  /teams/join/&lt;invite-code&gt;
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <LiquidButton type="button" variant="secondary" onClick={() => setStep(2)}>
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </LiquidButton>
            <LiquidButton type="button" variant="primary" onClick={() => setStep(4)}>
              <span>Next: Team Settings</span>
              <ArrowRight className="h-4 w-4" />
            </LiquidButton>
          </div>
        </div>
      )}

      {/* STEP 4: TEAM SETTINGS */}
      {step === 4 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
                Team Visibility
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['public', 'private'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVisibility(v)}
                    className={cn(
                      'rounded-xl border p-3 text-left transition-all',
                      visibility === v
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)]',
                    )}
                  >
                    <p className="flex items-center gap-1.5 text-xs font-semibold capitalize text-[var(--text-primary)]">
                      {v === 'private' && <Lock className="h-3.5 w-3.5 text-[var(--accent)]" />}
                      <span>{v} Team</span>
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      {v === 'public'
                        ? 'Discoverable in Explore & handle search'
                        : 'Accessible only via invite code/link'}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
                Joining Policy
              </label>
              <select
                value={joinMode}
                onChange={(e) => setJoinMode(e.target.value as 'open' | 'approval' | 'invite_only')}
                className="liquid-input h-11 px-3 text-sm"
              >
                <option value="approval">Approval Required (Leader reviews requests)</option>
                <option value="open">Open Joining (Instant join up to member limit)</option>
                <option value="invite_only">Invite Only (Requires invite code or link)</option>
              </select>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Allow Join Requests
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Toggle whether students can submit membership requests.
                </p>
              </div>
              <input
                type="checkbox"
                checked={allowJoinRequests}
                onChange={(e) => setAllowJoinRequests(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </div>

            <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Launch Summary
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {name} ({normalizedUsername}) · Max {maxMembers} members · {requiredSkills.length}{' '}
                required skills
              </p>
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <LiquidButton type="button" variant="secondary" onClick={() => setStep(3)}>
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </LiquidButton>
            <LiquidButton
              type="button"
              variant="primary"
              size="lg"
              disabled={submitting}
              onClick={handleCreateTeam}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Creating Team Workspace...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Create Team &amp; Open Workspace</span>
                </>
              )}
            </LiquidButton>
          </div>
        </div>
      )}
    </div>
  );
}
