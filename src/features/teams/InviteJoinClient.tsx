'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { LiquidButton, LiquidLinkButton } from '@/components/ui/LiquidButton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { buildTeamsMediaUrl } from '@/lib/teams-media-url';
import type { TeamSummaryItem } from '@/types/teams';

export function InviteJoinClient({
  code,
  team,
  schemaMissing,
  isAuthenticated,
}: {
  code: string;
  team: TeamSummaryItem | null;
  schemaMissing: boolean;
  isAuthenticated: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [skills, setSkills] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (schemaMissing) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16">
        <div className="liquid-panel p-8 text-center">
          <p className="font-mono text-xs uppercase text-amber-600 dark:text-amber-400">Migration Required</p>
          <h1 className="mt-2 font-serif text-2xl text-[var(--text-primary)]">
            Run 0013_teams_and_projects_module.sql first
          </h1>
        </div>
      </div>
    );
  }

  if (!team) {
    return (
      <div className="mx-auto max-w-xl px-5 py-16">
        <div className="liquid-panel p-8 text-center space-y-4">
          <KeyRound className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
          <h1 className="font-serif text-3xl font-medium text-[var(--text-primary)]">
            Invitation Not Found or Expired
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Code <code className="font-mono">{code}</code> does not match any active team invitation.
          </p>
          <LiquidLinkButton href="/teams?section=explore" variant="primary">
            Browse Open Teams
          </LiquidLinkButton>
        </div>
      </div>
    );
  }

  const logoUrl = buildTeamsMediaUrl(team.logoPath);
  const isFull = team.memberCount >= team.maxMembers;

  const handleJoin = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/teams/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId: team.id,
          inviteCode: code,
          method: 'invite_url',
          message,
          skills,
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
        setFeedback({ type: 'err', text: json.error || 'Could not process invite.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message || 'Done!' });
      if (json.joinedDirectly && json.workspacePath) {
        router.push(json.workspacePath);
      } else {
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error processing invite.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-5 py-14 sm:px-8">
      <div className="liquid-panel-strong p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--glass-stroke)] pb-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--accent)]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Team Invitation · {code}</span>
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-secondary)]">
            <Users className="h-3.5 w-3.5" />
            <span>
              {team.memberCount}/{team.maxMembers} Members
            </span>
          </span>
        </div>

        <div className="flex items-start gap-4">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={team.name}
              className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--glass-stroke)] object-cover"
            />
          ) : (
            <UserAvatar name={team.name} size="lg" className="rounded-2xl" />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-3xl font-medium text-[var(--text-primary)]">
              {team.name}
            </h1>
            <p className="font-mono text-sm text-[var(--accent)]">{team.username}</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Project: <strong>{team.projectTitle}</strong> · {team.projectCategory}
            </p>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{team.description}</p>

        <div className="flex flex-wrap gap-2 text-xs">
          {team.visibility === 'private' && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-2.5 py-1 text-[var(--text-secondary)]">
              <Lock className="h-3 w-3" /> Private Workspace
            </span>
          )}
          <span className="rounded-full border border-[var(--glass-stroke)] px-2.5 py-1 text-[var(--text-secondary)]">
            Team Lead: {team.ownerName}
          </span>
          {team.departmentName && (
            <span className="rounded-full border border-[var(--glass-stroke)] px-2.5 py-1 text-[var(--text-secondary)]">
              {team.departmentName}
            </span>
          )}
        </div>

        {team.requiredSkills.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {team.requiredSkills.map((sk) => (
              <span
                key={sk}
                className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--accent)]"
              >
                {sk}
              </span>
            ))}
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={
              feedback.type === 'ok'
                ? 'rounded-2xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300'
                : 'rounded-2xl border border-red-500/35 bg-red-500/12 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300'
            }
          >
            {feedback.text}
          </div>
        )}

        {!isAuthenticated ? (
          <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--text-secondary)]">
              Sign in with your verified BTech Corner student account to join this team.
            </p>
            <LiquidLinkButton
              href={`/login?next=${encodeURIComponent(`/teams/join/${code}`)}`}
              variant="primary"
              size="md"
            >
              Sign In to Continue
            </LiquidLinkButton>
          </div>
        ) : team.viewerRole ? (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> You are already a member of this team.
            </span>
            <Link
              href={`/teams/${team.id}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Open Workspace <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : team.viewerHasPendingRequest ? (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs font-medium text-amber-700 dark:text-amber-300">
            Your join request is pending leader review.
          </div>
        ) : isFull ? (
          <div className="rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-xs font-medium text-red-700 dark:text-red-300">
            This team has reached its {team.maxMembers}-member capacity limit.
          </div>
        ) : (
          <div className="space-y-4 border-t border-[var(--glass-stroke)] pt-4">
            {team.joinMode === 'approval' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                  placeholder="Your skills (e.g., React, Python)"
                  className="liquid-input h-10 px-3 text-xs"
                />
                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Optional note for team leader"
                  className="liquid-input h-10 px-3 text-xs"
                />
              </div>
            )}

            <LiquidButton
              type="button"
              variant="primary"
              size="lg"
              disabled={submitting}
              onClick={handleJoin}
              className="w-full sm:w-auto"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              <span>
                {team.joinMode === 'approval' ? 'Request to Join via Invite' : 'Join Team Now'}
              </span>
            </LiquidButton>
          </div>
        )}
      </div>
    </div>
  );
}
