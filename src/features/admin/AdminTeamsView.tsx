'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Ban,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileWarning,
  Heart,
  Layers,
  Rocket,
  Search,
  Sparkles,
  Star,
  StarOff,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { cn } from '@/lib/utils';
import type { AdminTeamsBundle } from '@/types/teams';

type AdminTeamsTab = 'teams' | 'projects' | 'reports';

export function AdminTeamsView({ initialBundle }: { initialBundle: AdminTeamsBundle }) {
  const [bundle, setBundle] = useState<AdminTeamsBundle>(initialBundle);
  const [activeTab, setActiveTab] = useState<AdminTeamsTab>('teams');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [pendingAction, setPendingAction] = useState<{
    action:
      | 'suspend_team'
      | 'unsuspend_team'
      | 'remove_team'
      | 'feature_project'
      | 'unfeature_project'
      | 'hide_project'
      | 'restore_project'
      | 'remove_project'
      | 'resolve_report'
      | 'dismiss_report';
    targetId: string;
    label: string;
    destructive: boolean;
    reasonRequired: boolean;
  } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const refreshData = async () => {
    try {
      const res = await fetch('/api/admin/teams', { cache: 'no-store' });
      if (!res.ok) {
        setToast({ type: 'err', text: 'Could not refresh teams data. Please try again.' });
        return;
      }
      const next = (await res.json()) as AdminTeamsBundle;
      setBundle(next);
    } catch {
      setToast({ type: 'err', text: 'Network error while refreshing teams data.' });
    }
  };

  const executeAction = async () => {
    if (!pendingAction) return;
    setBusy(true);
    setErrorModal(null);
    try {
      const res = await fetch('/api/admin/teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: pendingAction.action,
          targetId: pendingAction.targetId,
          reason,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setErrorModal(json.error || 'Action could not be completed.');
        return;
      }
      await refreshData();
      setToast({
        type: 'ok',
        text: `Completed "${pendingAction.action.replace(/_/g, ' ')}" for ${pendingAction.label}.`,
      });
      setPendingAction(null);
      setReason('');
    } catch {
      setErrorModal('Network error communicating with server.');
    } finally {
      setBusy(false);
    }
  };

  const filteredTeams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bundle.teams.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.username.toLowerCase().includes(q) ||
        t.projectTitle.toLowerCase().includes(q) ||
        t.ownerName.toLowerCase().includes(q)
      );
    });
  }, [bundle.teams, searchQuery, statusFilter]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bundle.projects.filter((p) => {
      if (statusFilter === 'featured' && !p.isFeatured) return false;
      if (statusFilter === 'hidden' && p.moderationStatus !== 'hidden') return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.ownerName.toLowerCase().includes(q) ||
        (p.teamUsername?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [bundle.projects, searchQuery, statusFilter]);

  if (bundle.schemaMissing) {
    return (
      <div className="liquid-panel p-8">
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-700 dark:text-amber-300">
          Database Migration Needed
        </span>
        <h1 className="mt-3 font-serif text-3xl font-medium text-[var(--text-primary)]">
          Teams &amp; Projects Administration
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
          Run{' '}
          <code className="rounded bg-[var(--glass-surface-strong)] px-1.5 py-0.5 font-mono text-xs text-[var(--accent)]">
            supabase/migrations/0013_teams_and_projects_module.sql
          </code>{' '}
          in your Supabase SQL Editor before managing teams, featured projects, and reports.
        </p>
      </div>
    );
  }

  const statCards = [
    { label: 'Total Teams', value: bundle.stats.totalTeams, icon: Users },
    { label: 'Active Teams', value: bundle.stats.activeTeams, icon: Rocket },
    { label: 'Suspended Teams', value: bundle.stats.suspendedTeams, icon: Ban },
    { label: 'Projects Showcase', value: bundle.stats.totalProjects, icon: Layers },
    { label: 'Featured Projects', value: bundle.stats.featuredProjects, icon: Sparkles },
    { label: 'Total Likes', value: bundle.stats.totalProjectLikes, icon: Heart },
    { label: 'Unique Views', value: bundle.stats.totalProjectViews, icon: Eye },
    { label: 'Open Project Reports', value: bundle.stats.openProjectReports, icon: FileWarning },
  ];

  return (
    <div className="space-y-6">
      <div className="liquid-panel p-6 sm:p-8">
        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--accent)]">
          <Rocket className="h-3 w-3" aria-hidden="true" />
          <span>Teams &amp; Projects Governance</span>
        </span>
        <h1 className="mt-3 font-serif text-3xl font-medium text-[var(--text-primary)]">
          Teams, Projects &amp; Showcase Control
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
          Monitor student teams, suspend rule-breaking workspaces, feature top student projects, and review submitted project reports. Every action writes to immutable audit logs.
        </p>
      </div>

      {toast && (
        <div
          role="status"
          className={cn(
            'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium',
            toast.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300',
          )}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notification">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="liquid-card p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  {card.label}
                </span>
                <Icon className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-serif text-2xl font-medium text-[var(--text-primary)]">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Tabs & Search */}
      <div className="liquid-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'teams', label: `All Teams (${bundle.teams.length})` },
                { id: 'projects', label: `All Projects (${bundle.projects.length})` },
                { id: 'reports', label: `Project Reports (${bundle.reports.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setStatusFilter('all');
                }}
                className={cn(
                  'rounded-full border px-4 py-2 text-xs font-semibold transition-all',
                  activeTab === tab.id
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 sm:min-w-[220px]">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, @handle, creator..."
                className="liquid-input h-9 pl-9 pr-3 text-xs"
              />
            </div>
            {activeTab === 'teams' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="liquid-input h-9 w-auto px-3 text-xs"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="archived">Archived</option>
              </select>
            )}
            {activeTab === 'projects' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="liquid-input h-9 w-auto px-3 text-xs"
              >
                <option value="all">All projects</option>
                <option value="featured">Featured only</option>
                <option value="hidden">Hidden only</option>
              </select>
            )}
          </div>
        </div>

        {/* TEAMS TAB */}
        {activeTab === 'teams' && (
          <div className="space-y-3">
            {filteredTeams.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
                No teams match your filter criteria.
              </p>
            ) : (
              filteredTeams.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-[var(--text-primary)]">{t.name}</span>
                      <span className="font-mono text-xs text-[var(--accent)]">{t.username}</span>
                      <span className="rounded-full border border-[var(--glass-stroke)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        {t.teamCode}
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase',
                          t.status === 'active'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : t.status === 'suspended'
                              ? 'bg-red-500/12 text-red-700 dark:text-red-300'
                              : 'bg-slate-500/12 text-[var(--text-secondary)]',
                        )}
                      >
                        {t.status}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Project: <strong>{t.projectTitle}</strong> · {t.projectCategory} · Owner:{' '}
                      {t.ownerName} · Members: {t.memberCount}/{t.maxMembers}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      href={`/teams/${t.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                    >
                      <span>Workspace</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                    {t.status === 'suspended' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReason('Reviewed and restored team workspace.');
                          setPendingAction({
                            action: 'unsuspend_team',
                            targetId: t.id,
                            label: t.name,
                            destructive: false,
                            reasonRequired: false,
                          });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Restore</span>
                      </button>
                    ) : t.status !== 'removed' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReason('');
                          setPendingAction({
                            action: 'suspend_team',
                            targetId: t.id,
                            label: t.name,
                            destructive: true,
                            reasonRequired: true,
                          });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 text-xs font-semibold text-amber-700 dark:text-amber-300"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>Suspend</span>
                      </button>
                    ) : null}
                    {t.status !== 'removed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReason('');
                          setPendingAction({
                            action: 'remove_team',
                            targetId: t.id,
                            label: t.name,
                            destructive: true,
                            reasonRequired: true,
                          });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-red-500/35 bg-red-500/10 px-3 text-xs font-semibold text-red-700 dark:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* PROJECTS TAB */}
        {activeTab === 'projects' && (
          <div className="space-y-3">
            {filteredProjects.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
                No projects match your filter criteria.
              </p>
            ) : (
              filteredProjects.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-[var(--text-primary)]">{p.title}</span>
                      {p.isFeatured && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                          <Sparkles className="h-2.5 w-2.5" />
                          Featured
                        </span>
                      )}
                      <span className="rounded-full border border-[var(--glass-stroke)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        {p.moderationStatus}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {p.category} · Builder: {p.ownerName}
                      {p.teamUsername ? ` (${p.teamUsername})` : ''} · {p.viewsCount} views · {p.likesCount} likes · {p.commentsCount} comments
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      href={`/teams/projects/${p.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                    >
                      <span>View</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setReason(
                          p.isFeatured ? 'Removed featured badge' : 'Highlighted standout engineering project',
                        );
                        setPendingAction({
                          action: p.isFeatured ? 'unfeature_project' : 'feature_project',
                          targetId: p.id,
                          label: p.title,
                          destructive: false,
                          reasonRequired: false,
                        });
                      }}
                      className={cn(
                        'inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold',
                        p.isFeatured
                          ? 'border-slate-400/35 bg-slate-500/10 text-[var(--text-secondary)]'
                          : 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300',
                      )}
                    >
                      {p.isFeatured ? <StarOff className="h-3.5 w-3.5" /> : <Star className="h-3.5 w-3.5" />}
                      <span>{p.isFeatured ? 'Unfeature' : 'Feature'}</span>
                    </button>
                    {p.moderationStatus !== 'removed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReason('');
                          setPendingAction({
                            action: p.moderationStatus === 'hidden' ? 'restore_project' : 'hide_project',
                            targetId: p.id,
                            label: p.title,
                            destructive: p.moderationStatus !== 'hidden',
                            reasonRequired: p.moderationStatus !== 'hidden',
                          });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        {p.moderationStatus === 'hidden' ? (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            <span>Restore</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            <span>Hide</span>
                          </>
                        )}
                      </button>
                    )}
                    {p.moderationStatus !== 'removed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReason('');
                          setPendingAction({
                            action: 'remove_project',
                            targetId: p.id,
                            label: p.title,
                            destructive: true,
                            reasonRequired: true,
                          });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-red-500/35 bg-red-500/10 px-3 text-xs font-semibold text-red-700 dark:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* REPORTS TAB */}
        {activeTab === 'reports' && (
          <div className="space-y-3">
            {bundle.reports.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
                No project reports have been submitted yet.
              </p>
            ) : (
              bundle.reports.map((rep) => (
                <div
                  key={rep.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-[var(--text-primary)]">
                        {rep.projectTitle}
                      </span>
                      <span className="rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-red-700 dark:text-red-300">
                        {rep.status}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[var(--accent)]">Reason: {rep.reason}</p>
                    {rep.details && <p className="text-xs text-[var(--text-secondary)]">{rep.details}</p>}
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Reported by {rep.reporterName} · {new Date(rep.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      href={`/teams/projects/${rep.projectId}`}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-3 text-xs font-medium text-[var(--text-primary)]"
                    >
                      Inspect Project
                    </Link>
                    {(rep.status === 'open' || rep.status === 'under_review') && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setReason('Actioned & resolved by moderation team.');
                            setPendingAction({
                              action: 'resolve_report',
                              targetId: rep.id,
                              label: rep.projectTitle,
                              destructive: false,
                              reasonRequired: false,
                            });
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReason('No policy violation identified.');
                            setPendingAction({
                              action: 'dismiss_report',
                              targetId: rep.id,
                              label: rep.projectTitle,
                              destructive: false,
                              reasonRequired: false,
                            });
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-3 text-xs font-medium text-[var(--text-secondary)]"
                        >
                          Dismiss
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <AdminConfirmModal
        open={Boolean(pendingAction)}
        title={
          pendingAction ? `Confirm ${pendingAction.action.replace(/_/g, ' ')}` : 'Confirm action'
        }
        description={
          pendingAction
            ? `Target: ${pendingAction.label}. This moderation event is recorded in immutable audit logs.`
            : ''
        }
        confirmLabel="Execute"
        destructive={pendingAction?.destructive ?? false}
        busy={busy}
        reasonRequired={pendingAction?.reasonRequired ?? false}
        reasonValue={reason}
        onReasonChange={setReason}
        errorMessage={errorModal}
        onCancel={() => {
          if (!busy) {
            setPendingAction(null);
            setErrorModal(null);
          }
        }}
        onConfirm={executeAction}
      />
    </div>
  );
}
