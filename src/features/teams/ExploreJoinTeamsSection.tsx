'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  AtSign,
  CheckCircle2,
  ChevronDown,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { buildTeamsMediaUrl } from '@/lib/teams-media-url';
import { PROJECT_CATEGORIES } from '@/lib/validations/teams';
import { cn } from '@/lib/utils';
import type { TeamSummaryItem } from '@/types/teams';

function extractCodeFromInput(raw: string): string {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/\/teams\/join\/([A-Za-z0-9_-]+)/i);
  if (urlMatch?.[1]) return urlMatch[1].toUpperCase();
  return trimmed.toUpperCase();
}

export function ExploreJoinTeamsSection({
  exploreTeams,
  isAuthenticated,
  onToast,
  onJoinedOrRequested,
}: {
  exploreTeams: TeamSummaryItem[];
  isAuthenticated: boolean;
  onToast: (msg: { type: 'ok' | 'err'; text: string }) => void;
  onJoinedOrRequested: () => void;
}) {
  const router = useRouter();
  const [joinMethodTab, setJoinMethodTab] = useState<'browse' | 'username' | 'code'>('browse');
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  // Method A & B/C lookup state
  const [usernameInput, setUsernameInput] = useState('');
  const [codeOrUrlInput, setCodeOrUrlInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [matchedTeam, setMatchedTeam] = useState<TeamSummaryItem | null>(null);
  const [matchedVia, setMatchedVia] = useState<'search' | 'invite_code' | 'invite_url'>('search');
  const [matchedInviteCode, setMatchedInviteCode] = useState<string>('');
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Join Request modal
  const [joiningTeam, setJoiningTeam] = useState<{
    team: TeamSummaryItem;
    method: 'search' | 'invite_code' | 'invite_url';
    inviteCode?: string;
  } | null>(null);
  const [pitchMessage, setPitchMessage] = useState('');
  const [pitchSkills, setPitchSkills] = useState('');
  const [busyTeamId, setBusyTeamId] = useState<string | null>(null);

  const filteredTeams = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return exploreTeams.filter((t) => {
      if (categoryFilter && t.projectCategory !== categoryFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.username.toLowerCase().includes(q) ||
        t.projectTitle.toLowerCase().includes(q) ||
        t.requiredSkills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [categoryFilter, exploreTeams, searchText]);

  const handleLookupByUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usernameInput.trim()) return;
    setLookingUp(true);
    setLookupError(null);
    setMatchedTeam(null);
    try {
      const res = await fetch(
        `/api/teams/join?username=${encodeURIComponent(usernameInput.trim())}`,
        { cache: 'no-store' },
      );
      const json = (await res.json()) as { team?: TeamSummaryItem; error?: string };
      if (!res.ok || !json.team) {
        setLookupError(json.error || 'No matching open team found with that @username.');
        return;
      }
      setMatchedTeam(json.team);
      setMatchedVia('search');
      setMatchedInviteCode('');
    } catch {
      setLookupError('Network error searching team username.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleLookupByCodeOrUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const isUrl = codeOrUrlInput.includes('/teams/join/');
    const code = extractCodeFromInput(codeOrUrlInput);
    if (!code) return;
    setLookingUp(true);
    setLookupError(null);
    setMatchedTeam(null);
    try {
      const res = await fetch(`/api/teams/join?code=${encodeURIComponent(code)}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as { team?: TeamSummaryItem; error?: string };
      if (!res.ok || !json.team) {
        setLookupError(json.error || 'Invalid or expired invitation code / link.');
        return;
      }
      setMatchedTeam(json.team);
      setMatchedVia(isUrl ? 'invite_url' : 'invite_code');
      setMatchedInviteCode(code);
    } catch {
      setLookupError('Network error validating invitation.');
    } finally {
      setLookingUp(false);
    }
  };

  const executeJoin = async (params: {
    team: TeamSummaryItem;
    method: 'search' | 'invite_code' | 'invite_url';
    inviteCode?: string;
    message?: string;
    skills?: string;
  }) => {
    if (!isAuthenticated) {
      onToast({ type: 'err', text: 'Sign in first to join or request membership.' });
      router.push('/login?next=/teams');
      return;
    }

    setBusyTeamId(params.team.id);
    try {
      const res = await fetch('/api/teams/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId: params.team.id,
          teamUsername: params.team.username,
          inviteCode: params.inviteCode,
          method: params.method,
          message: params.message ?? '',
          skills: params.skills ?? '',
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        joinedDirectly?: boolean;
        workspacePath?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.success) {
        onToast({ type: 'err', text: json.error || 'Could not process join request.' });
        return;
      }
      onToast({ type: 'ok', text: json.message || 'Done!' });
      setJoiningTeam(null);
      setPitchMessage('');
      onJoinedOrRequested();
      if (json.joinedDirectly && json.workspacePath) {
        router.push(json.workspacePath);
      } else {
        router.refresh();
      }
    } catch {
      onToast({ type: 'err', text: 'Network error submitting request.' });
    } finally {
      setBusyTeamId(null);
    }
  };

  const renderTeamCard = (
    team: TeamSummaryItem,
    method: 'search' | 'invite_code' | 'invite_url' = 'search',
    inviteCode?: string,
  ) => {
    const logoUrl = buildTeamsMediaUrl(team.logoPath);
    const isFull = team.memberCount >= team.maxMembers;
    const isOpenJoin = team.joinMode === 'open' || (team.joinMode === 'invite_only' && Boolean(inviteCode));

    return (
      <div key={team.id} className="liquid-card liquid-card-hover flex flex-col justify-between p-5">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt={team.name}
                  className="h-11 w-11 shrink-0 rounded-2xl border border-[var(--glass-stroke)] object-cover"
                />
              ) : (
                <UserAvatar name={team.name} size="md" className="rounded-2xl" />
              )}
              <div className="min-w-0">
                <Link
                  href={`/teams/${team.id}`}
                  className="block truncate font-serif text-lg font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                >
                  {team.name}
                </Link>
                <p className="truncate font-mono text-xs text-[var(--accent)]">{team.username}</p>
              </div>
            </div>

            <span className="shrink-0 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
              {team.memberCount}/{team.maxMembers}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
              {team.projectCategory}
            </span>
            {team.visibility === 'private' && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                <Lock className="h-2.5 w-2.5" />
                Private
              </span>
            )}
            <span className="rounded-full border border-[var(--glass-stroke)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
              {team.joinMode === 'open'
                ? 'Open Join'
                : team.joinMode === 'invite_only'
                  ? 'Invite Only'
                  : 'Approval Required'}
            </span>
          </div>

          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Building: {team.projectTitle}
            </p>
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              {team.description}
            </p>
          </div>

          {team.requiredSkills.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {team.requiredSkills.slice(0, 5).map((skill) => (
                <span
                  key={skill}
                  className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--glass-stroke)] pt-3">
          <div className="text-[11px] text-[var(--text-muted)]">
            Lead: <span className="font-medium text-[var(--text-secondary)]">{team.ownerName}</span>
            {team.departmentName ? ` · ${team.departmentName}` : ''}
          </div>

          {team.viewerRole ? (
            <Link
              href={`/teams/${team.id}`}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent)]"
            >
              <span>Open Workspace</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : team.viewerHasPendingRequest ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <CheckCircle2 className="h-3 w-3" />
              Pending Approval
            </span>
          ) : isFull ? (
            <span className="rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
              Team Full
            </span>
          ) : team.joinMode === 'invite_only' && !inviteCode ? (
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              Invite Required
            </span>
          ) : (
            <LiquidButton
              type="button"
              variant="primary"
              size="sm"
              disabled={busyTeamId === team.id}
              onClick={() => {
                if (isOpenJoin) {
                  executeJoin({ team, method, inviteCode });
                } else {
                  setJoiningTeam({ team, method, inviteCode });
                }
              }}
            >
              {busyTeamId === team.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              <span>{isOpenJoin ? 'Join Team' : 'Request to Join'}</span>
            </LiquidButton>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Joining Methods Switcher */}
      <div className="liquid-panel space-y-4 p-4 sm:space-y-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-xl font-medium text-[var(--text-primary)] sm:text-2xl">
              Discover &amp; Join Project Teams
            </h2>
            <p className="mt-1 hidden text-xs text-[var(--text-secondary)] sm:block">
              Browse active campus teams or join via <strong>@team_username</strong>, invitation code, or direct invite URL.
            </p>
          </div>

          {/* Desktop Join Method Tabs */}
          <div className="hidden flex-wrap gap-2 sm:flex">
            <button
              type="button"
              onClick={() => setJoinMethodTab('browse')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all',
                joinMethodTab === 'browse'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-secondary)]',
              )}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Explore All Teams</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setJoinMethodTab('username');
                setMatchedTeam(null);
                setLookupError(null);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all',
                joinMethodTab === 'username'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-secondary)]',
              )}
            >
              <AtSign className="h-3.5 w-3.5" />
              <span>By @Username</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setJoinMethodTab('code');
                setMatchedTeam(null);
                setLookupError(null);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all',
                joinMethodTab === 'code'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-secondary)]',
              )}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Invite Code / URL</span>
            </button>
          </div>

          {/* Mobile Expandable Invitation Options */}
          <details className="group overflow-hidden rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] sm:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
              <span className="inline-flex items-center gap-2">
                <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                <span>Join with Invite Code or @Handle</span>
              </span>
              <ChevronDown
                className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="grid grid-cols-3 gap-1.5 border-t border-[var(--glass-stroke)] p-2">
              <button
                type="button"
                onClick={() => setJoinMethodTab('browse')}
                className={cn(
                  'rounded-xl border px-2 py-2 text-[11px] font-semibold',
                  joinMethodTab === 'browse'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-secondary)]',
                )}
              >
                Browse
              </button>
              <button
                type="button"
                onClick={() => {
                  setJoinMethodTab('username');
                  setMatchedTeam(null);
                  setLookupError(null);
                }}
                className={cn(
                  'rounded-xl border px-2 py-2 text-[11px] font-semibold',
                  joinMethodTab === 'username'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-secondary)]',
                )}
              >
                @Handle
              </button>
              <button
                type="button"
                onClick={() => {
                  setJoinMethodTab('code');
                  setMatchedTeam(null);
                  setLookupError(null);
                }}
                className={cn(
                  'rounded-xl border px-2 py-2 text-[11px] font-semibold',
                  joinMethodTab === 'code'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-secondary)]',
                )}
              >
                Invite Code
              </button>
            </div>
          </details>
        </div>

        {/* Method A: Search by unique team username */}
        {joinMethodTab === 'username' && (
          <div className="space-y-4">
            <form onSubmit={handleLookupByUsername} className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <AtSign className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Enter exact team username (e.g., @cyberguard)"
                  className="liquid-input h-11 pl-10 pr-4 font-mono text-sm"
                />
              </div>
              <LiquidButton type="submit" variant="primary" disabled={lookingUp}>
                {lookingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                <span>Find Team</span>
              </LiquidButton>
            </form>

            {lookupError && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{lookupError}</p>
            )}
            {matchedTeam && (
              <div className="max-w-xl">
                {renderTeamCard(matchedTeam, matchedVia, matchedInviteCode)}
              </div>
            )}
          </div>
        )}

        {/* Method B & C: Enter invite code or paste invite URL */}
        {joinMethodTab === 'code' && (
          <div className="space-y-4">
            <form onSubmit={handleLookupByCodeOrUrl} className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  value={codeOrUrlInput}
                  onChange={(e) => setCodeOrUrlInput(e.target.value)}
                  placeholder="Paste invitation code (e.g., K7X92MPA) or invite URL (/teams/join/...)"
                  className="liquid-input h-11 pl-10 pr-4 font-mono text-sm"
                />
              </div>
              <LiquidButton type="submit" variant="primary" disabled={lookingUp}>
                {lookingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                <span>Verify Invitation</span>
              </LiquidButton>
            </form>

            {lookupError && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{lookupError}</p>
            )}
            {matchedTeam && (
              <div className="max-w-xl">
                {renderTeamCard(matchedTeam, matchedVia, matchedInviteCode)}
              </div>
            )}
          </div>
        )}

        {/* Browse Directory */}
        {joinMethodTab === 'browse' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search teams by name, @username, project title, or required skills..."
                  className="liquid-input h-10 pl-10 pr-3 text-xs"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="liquid-input h-10 px-3 text-xs"
              >
                <option value="">All Categories</option>
                {PROJECT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {filteredTeams.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--glass-stroke)] p-10 text-center">
                <Users className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
                <p className="mt-2 font-serif text-lg text-[var(--text-primary)]">
                  No open teams match this filter yet
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Switch to the Create tab to launch the first team in this track or clear your filters.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredTeams.map((t) => renderTeamCard(t, 'search'))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Approval Request Modal */}
      {joiningTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="liquid-panel-strong w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                  Request to Join {joiningTeam.team.name}
                </h3>
                <p className="font-mono text-xs text-[var(--accent)]">{joiningTeam.team.username}</p>
              </div>
              <button
                type="button"
                onClick={() => setJoiningTeam(null)}
                aria-label="Close modal"
                className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
                Your Skills (comma-separated)
              </label>
              <input
                value={pitchSkills}
                onChange={(e) => setPitchSkills(e.target.value)}
                placeholder="e.g., React, Python, UI Design"
                className="liquid-input h-10 px-3 text-xs"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
                Note to Team Leader (Optional)
              </label>
              <textarea
                rows={3}
                value={pitchMessage}
                onChange={(e) => setPitchMessage(e.target.value)}
                placeholder="Briefly share why you'd like to collaborate and what you can build..."
                className="liquid-input p-3 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <LiquidButton type="button" variant="secondary" size="sm" onClick={() => setJoiningTeam(null)}>
                Cancel
              </LiquidButton>
              <LiquidButton
                type="button"
                variant="primary"
                size="sm"
                disabled={busyTeamId === joiningTeam.team.id}
                onClick={() =>
                  executeJoin({
                    team: joiningTeam.team,
                    method: joiningTeam.method,
                    inviteCode: joiningTeam.inviteCode,
                    message: pitchMessage,
                    skills: pitchSkills,
                  })
                }
              >
                {busyTeamId === joiningTeam.team.id ? 'Sending...' : 'Send Join Request'}
              </LiquidButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
