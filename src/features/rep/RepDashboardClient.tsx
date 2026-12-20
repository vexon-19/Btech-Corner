'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  FileWarning,
  Megaphone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { VerifiedRepBadge } from '@/components/ui/VerifiedRepBadge';
import {
  REP_PERMISSION_KEYS,
  REP_PERMISSION_LABELS,
  type RepPermissionsMap,
} from '@/lib/college-rep-permissions';
import { cn } from '@/lib/utils';

type RepTab = 'overview' | 'resources' | 'events' | 'moderation' | 'announcements';

interface OverviewPayload {
  scope: {
    isSuperAdmin: boolean;
    college: { id: string; name: string; short_name: string; city: string; state: string };
    branchId: string | null;
    branchName: string | null;
    title: string;
    permissions: RepPermissionsMap;
    branches: { id: string; name: string; short_name: string }[];
  };
  stats: {
    pendingResources: number;
    approvedResources: number;
    rejectedResources: number;
    upcomingEvents: number;
    totalStudents: number;
    totalDownloads: number;
    totalDiscussions: number;
    hiddenDiscussions: number;
  };
  events: {
    id: string;
    title: string;
    status: string;
    start_date: string;
    event_type: string;
    venue: string;
    visibility: string;
  }[];
  announcements: {
    id: string;
    title: string;
    body: string;
    branch_id: string | null;
    published_at: string;
  }[];
  recentActivity: {
    id: string;
    action: string;
    reason: string | null;
    created_at: string;
    target_table: string;
  }[];
}

interface RepResourceItem {
  id: string;
  title: string;
  description: string;
  subjectName: string;
  resourceType: string;
  status: string;
  moderationNotes: string | null;
  branchName: string;
  semesterLabel: string;
  categoryName: string;
  contributorName: string;
  createdAt: string;
}

interface RepModerationPayload {
  reports: {
    id: string;
    reason: string;
    details: string;
    discussions: { id: string; title: string; is_hidden: boolean } | null;
  }[];
  discussions: {
    id: string;
    title: string;
    body: string;
    is_hidden: boolean;
    moderation_reason: string | null;
    created_at: string;
  }[];
}

export function RepDashboardClient({
  repName,
  isSuperAdmin,
  initialScope,
}: {
  repName: string;
  isSuperAdmin: boolean;
  initialScope: {
    collegeId: string;
    collegeName: string;
    collegeShortName: string;
    branchId: string | null;
    branchName: string | null;
    title: string;
    permissions: RepPermissionsMap;
  };
}) {
  const [tab, setTab] = useState<RepTab>('overview');
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [resources, setResources] = useState<RepResourceItem[]>([]);
  const [resourceStatus, setResourceStatus] = useState<'pending_review' | 'approved' | 'rejected'>('pending_review');
  const [moderation, setModeration] = useState<RepModerationPayload | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Resource review confirmation modal
  const [pendingReview, setPendingReview] = useState<{
    item: RepResourceItem;
    action: 'approve' | 'reject';
  } | null>(null);
  const [reviewReason, setReviewReason] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annBranchId, setAnnBranchId] = useState(initialScope.branchId ?? '');

  // Event creation form (college-scoped only; server enforces scope & branch!)
  const [evTitle, setEvTitle] = useState('');
  const [evType, setEvType] = useState('workshop');
  const [evOrg, setEvOrg] = useState(initialScope.collegeShortName);
  const [evDesc, setEvDesc] = useState('');
  const [evVenue, setEvVenue] = useState('');
  const [evStartAt, setEvStartAt] = useState('');
  const [evRegUrl, setEvRegUrl] = useState('');
  const [evBranchId, setEvBranchId] = useState(initialScope.branchId ?? '');

  // Moderation modal
  const [pendingMod, setPendingMod] = useState<{
    discussionId: string;
    title: string;
    action: 'hide' | 'restore';
  } | null>(null);
  const [modReason, setModReason] = useState('');

  const perms = overview?.scope.permissions ?? initialScope.permissions;

  const showToast = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ text, type });
    window.setTimeout(() => setToast(null), 4000);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/rep/overview', { cache: 'no-store' });
      const json = (await res.json()) as OverviewPayload & { error?: string };
      if (!res.ok) {
        setError(json.error || 'Could not load representative dashboard.');
        return;
      }
      setOverview(json);
    } catch {
      setError('Network error while loading representative overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadResources = useCallback(async (status: 'pending_review' | 'approved' | 'rejected') => {
    if (!perms.resource_review && !isSuperAdmin) return;
    try {
      const res = await fetch(`/api/rep/resources?status=${status}`, { cache: 'no-store' });
      const json = (await res.json()) as { resources?: RepResourceItem[]; error?: string };
      if (!res.ok) {
        setError(json.error || 'Could not load college resources.');
        return;
      }
      setResources(json.resources ?? []);
    } catch {
      setError('Network error while loading resources.');
    }
  }, [isSuperAdmin, perms.resource_review]);

  const loadModeration = useCallback(async () => {
    if (!perms.college_content_moderate && !isSuperAdmin) return;
    try {
      const res = await fetch('/api/rep/moderation', { cache: 'no-store' });
      const json = (await res.json()) as RepModerationPayload & { error?: string };
      if (!res.ok) {
        setError(json.error || 'Could not load moderation queue.');
        return;
      }
      setModeration(json);
    } catch {
      setError('Network error while loading moderation queue.');
    }
  }, [isSuperAdmin, perms.college_content_moderate]);

  useEffect(() => {
    let active = true;
    fetch('/api/rep/overview', { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json()) as OverviewPayload & { error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(json.error || 'Could not load representative dashboard.');
          return;
        }
        setOverview(json);
      })
      .catch(() => {
        if (active) setError('Network error while loading representative overview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (tab === 'resources' && (perms.resource_review || isSuperAdmin)) {
      fetch(`/api/rep/resources?status=${resourceStatus}`, { cache: 'no-store' })
        .then(async (res) => {
          const json = (await res.json()) as { resources?: RepResourceItem[]; error?: string };
          if (!active) return;
          if (!res.ok) {
            setError(json.error || 'Could not load college resources.');
            return;
          }
          setResources(json.resources ?? []);
        })
        .catch(() => {
          if (active) setError('Network error while loading resources.');
        });
    } else if (tab === 'moderation' && (perms.college_content_moderate || isSuperAdmin)) {
      fetch('/api/rep/moderation', { cache: 'no-store' })
        .then(async (res) => {
          const json = (await res.json()) as RepModerationPayload & { error?: string };
          if (!active) return;
          if (!res.ok) {
            setError(json.error || 'Could not load moderation queue.');
            return;
          }
          setModeration(json);
        })
        .catch(() => {
          if (active) setError('Network error while loading moderation queue.');
        });
    }
    return () => {
      active = false;
    };
  }, [isSuperAdmin, perms.college_content_moderate, perms.resource_review, resourceStatus, tab]);

  const executeResourceReview = async () => {
    if (!pendingReview) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await fetch('/api/rep/resources', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resourceId: pendingReview.item.id,
          action: pendingReview.action,
          reason: reviewReason.trim(),
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setModalError(json.error || 'Action failed.');
        return;
      }
      setPendingReview(null);
      setReviewReason('');
      showToast(json.message || 'Resource status updated.');
      await Promise.all([loadOverview(), loadResources(resourceStatus)]);
    } catch {
      setModalError('Network error while updating resource.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overview) return;
    setBusy(true);
    try {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: evTitle.trim(),
          eventType: evType,
          description: evDesc.trim(),
          organizerName: evOrg.trim(),
          visibility: 'college',
          collegeId: overview.scope.college.id,
          branchId: overview.scope.branchId || (evBranchId || null),
          stateName: overview.scope.college.state || 'Madhya Pradesh',
          cityName: overview.scope.college.city || 'Indore',
          mode: evVenue.toLowerCase().includes('http') ? 'online' : 'in_person',
          venue: evVenue.trim(),
          registrationUrl: evRegUrl.trim(),
          startAt: evStartAt ? new Date(evStartAt).toISOString() : '',
          status: 'published',
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        showToast(json.error || 'Could not create event.', 'err');
        return;
      }
      setEvTitle('');
      setEvDesc('');
      setEvVenue('');
      setEvStartAt('');
      setEvRegUrl('');
      showToast(json.message || 'College event published!');
      await loadOverview();
    } catch {
      showToast('Network error while creating event.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleEventLifecycle = async (id: string, status: 'cancelled' | 'archived' | 'published') => {
    setBusy(true);
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error || 'Could not update event status.', 'err');
        return;
      }
      showToast(`Event marked ${status}.`);
      await loadOverview();
    } catch {
      showToast('Network error while updating event.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/rep/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: annTitle.trim(),
          body: annBody.trim(),
          branchId: initialScope.branchId || (annBranchId || null),
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        showToast(json.error || 'Could not publish announcement.', 'err');
        return;
      }
      setAnnTitle('');
      setAnnBody('');
      showToast(json.message || 'Announcement published.');
      await loadOverview();
    } catch {
      showToast('Network error while publishing announcement.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const executeModeration = async () => {
    if (!pendingMod) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await fetch('/api/rep/moderation', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          discussionId: pendingMod.discussionId,
          action: pendingMod.action,
          reason: modReason.trim(),
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setModalError(json.error || 'Moderation failed.');
        return;
      }
      setPendingMod(null);
      setModReason('');
      showToast(json.message || 'Moderation applied.');
      await Promise.all([loadModeration(), loadOverview()]);
    } catch {
      setModalError('Network error while moderating discussion.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: RepTab; label: string; icon: React.ComponentType<{ className?: string }>; allowed: boolean }[] = [
    { id: 'overview', label: 'Overview', icon: ShieldCheck, allowed: true },
    { id: 'resources', label: 'Resources Queue', icon: BookOpen, allowed: perms.resource_review || isSuperAdmin },
    { id: 'events', label: 'College Events', icon: Calendar, allowed: perms.event_create || perms.event_manage || isSuperAdmin },
    { id: 'moderation', label: 'Moderation', icon: FileWarning, allowed: perms.college_content_moderate || isSuperAdmin },
    { id: 'announcements', label: 'Announcements', icon: Megaphone, allowed: perms.college_announcements || isSuperAdmin },
  ];

  const stats = overview?.stats;

  return (
    <section className="relative min-h-[82vh] overflow-x-clip border-b border-[var(--glass-stroke)] py-8 sm:py-10 lg:py-14">
      {toast && (
        <div
          role="status"
          className={cn(
            'fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 max-w-[calc(100vw-2rem)] rounded-2xl border px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-xl sm:right-5 sm:bottom-6 sm:rounded-full',
            toast.type === 'err'
              ? 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300'
              : 'border-[var(--accent-border)] bg-[var(--glass-surface-strong)] text-[var(--text-primary)]',
          )}
        >
          {toast.text}
        </div>
      )}

      <div className="mx-auto max-w-[1380px] space-y-6 px-5 sm:px-8 lg:px-12">
        {/* Header */}
        <div className="liquid-card flex flex-wrap items-end justify-between gap-4 p-5 sm:p-8">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/35 bg-blue-500/10 px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-blue-600 dark:text-sky-400">
                <VerifiedRepBadge size="xs" />
                <span>{initialScope.title}</span>
              </span>
              <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1 font-mono text-[10px] uppercase text-[var(--text-secondary)]">
                {initialScope.branchName ? `Branch: ${initialScope.branchName}` : 'College-Wide Scope'}
              </span>
            </div>
            <h1 className="mt-3 font-serif text-3xl font-medium text-[var(--text-primary)] sm:text-4xl">
              {repName}&apos;s Campus Console
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Authorized for <strong>{overview?.scope.college.name || initialScope.collegeName}</strong>.
              Operations are strictly scoped to your assigned college and branch.
            </p>
          </div>
          <LiquidButton
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={() => void loadOverview()}
            className="rounded-full"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </LiquidButton>
        </div>

        {error && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error}
            </span>
            <button type="button" onClick={() => void loadOverview()} className="rounded-full border border-current/30 px-3 py-1 font-semibold">
              Retry
            </button>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
          {tabs.filter((t) => t.allowed).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-all',
                  active
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-[var(--glass-highlight)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Pending Resources', value: stats?.pendingResources ?? 0, icon: BookOpen },
                { label: 'Approved Resources', value: stats?.approvedResources ?? 0, icon: Check },
                { label: 'Rejected Resources', value: stats?.rejectedResources ?? 0, icon: X },
                { label: 'Upcoming Events', value: stats?.upcomingEvents ?? 0, icon: Calendar },
                ...(perms.college_analytics || isSuperAdmin
                  ? [
                      { label: 'College Students', value: stats?.totalStudents ?? 0, icon: Users },
                      { label: 'Total Downloads', value: stats?.totalDownloads ?? 0, icon: Activity },
                      { label: 'College Discussions', value: stats?.totalDiscussions ?? 0, icon: FileWarning },
                      { label: 'Hidden Posts', value: stats?.hiddenDiscussions ?? 0, icon: ShieldCheck },
                    ]
                  : []),
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.label} className="liquid-card p-5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-muted)]">
                        {card.label}
                      </span>
                      <Icon className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    </div>
                    <p className="mt-2.5 font-serif text-3xl font-medium tabular-nums text-[var(--text-primary)]">
                      {loading ? '—' : card.value}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="liquid-card p-6">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Granted Representative Permissions
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {REP_PERMISSION_KEYS.map((key) => (
                    <span
                      key={key}
                      className={cn(
                        'rounded-full border px-3 py-1 font-mono text-[10px] font-semibold uppercase',
                        perms[key]
                          ? 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-sky-300'
                          : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-muted)] line-through',
                      )}
                    >
                      {REP_PERMISSION_LABELS[key].label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="liquid-card p-6">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Recent Activity</h2>
                {(overview?.recentActivity ?? []).length === 0 ? (
                  <p className="mt-3 text-xs text-[var(--text-muted)]">
                    Your moderation and event activity will appear here.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-[var(--glass-stroke)]/50 text-xs">
                    {overview!.recentActivity.slice(0, 8).map((a) => (
                      <li key={a.id} className="py-2">
                        <span className="font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                          {a.action}
                        </span>
                        <span className="ml-2 text-[var(--text-muted)]">
                          {new Date(a.created_at).toLocaleString('en-IN')}
                        </span>
                        {a.reason && <p className="text-[var(--text-secondary)]">{a.reason}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* RESOURCES QUEUE */}
        {tab === 'resources' && (
          <div className="liquid-card space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Scoped Resource Review Queue
              </h2>
              <div className="flex gap-2">
                {(['pending_review', 'approved', 'rejected'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setResourceStatus(st)}
                    className={cn(
                      'rounded-full border px-3 py-1 font-mono text-[10px] font-semibold uppercase',
                      resourceStatus === st
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--glass-stroke)] text-[var(--text-secondary)]',
                    )}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {resources.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                No {resourceStatus.replace('_', ' ')} resources in your authorized scope.
              </p>
            ) : (
              <div className="space-y-3">
                {resources.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-xs"
                  >
                    <div className="max-w-2xl space-y-1">
                      <p className="font-semibold text-[var(--text-primary)]">{item.title}</p>
                      <p className="text-[var(--text-secondary)]">
                        {item.categoryName} · {item.branchName} · {item.semesterLabel} · {item.subjectName} · by {item.contributorName}
                      </p>
                      <p className="line-clamp-2 text-[var(--text-muted)]">{item.description}</p>
                      {item.moderationNotes && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-300">
                          Note: {item.moderationNotes}
                        </p>
                      )}
                      <Link
                        href={`/resources/${encodeURIComponent(item.id)}`}
                        className="inline-block font-semibold text-[var(--accent)] hover:underline"
                      >
                        Inspect Resource →
                      </Link>
                    </div>
                    {(perms.resource_approve || isSuperAdmin) && (
                      <div className="flex gap-2">
                        {item.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => {
                              setModalError(null);
                              setReviewReason('');
                              setPendingReview({ item, action: 'approve' });
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:opacity-90"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                        )}
                        {item.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => {
                              setModalError(null);
                              setReviewReason('');
                              setPendingReview({ item, action: 'reject' });
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-red-500/40 px-3 py-1.5 font-semibold text-red-600 hover:bg-red-500/10 dark:text-red-300"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* COLLEGE EVENTS */}
        {tab === 'events' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {(perms.event_create || isSuperAdmin) && (
              <form onSubmit={(e) => void handleCreateEvent(e)} className="liquid-card space-y-3 p-6 lg:col-span-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Plus className="h-4 w-4 text-[var(--accent)]" /> Create College Event
                </h2>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Scoped to {overview?.scope.college.short_name || initialScope.collegeShortName}
                  {initialScope.branchName ? ` · ${initialScope.branchName}` : ''}. All-India events remain Super Admin only.
                </p>
                <input required value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Event title" className="liquid-input h-9 px-3 text-xs" />
                <div className="grid grid-cols-2 gap-2.5">
                  <select value={evType} onChange={(e) => setEvType(e.target.value)} className="liquid-input h-9 px-3 text-xs">
                    <option value="workshop">Workshop</option>
                    <option value="hackathon">Hackathon</option>
                    <option value="seminar">Seminar</option>
                    <option value="competition">Competition</option>
                    <option value="fest">Fest</option>
                    <option value="tech_event">Tech Event</option>
                  </select>
                  <input required value={evOrg} onChange={(e) => setEvOrg(e.target.value)} placeholder="Organizer" className="liquid-input h-9 px-3 text-xs" />
                </div>
                {!initialScope.branchId && (overview?.scope.branches.length ?? 0) > 0 && (
                  <select value={evBranchId} onChange={(e) => setEvBranchId(e.target.value)} className="liquid-input h-9 px-3 text-xs">
                    <option value="">College-wide event</option>
                    {overview!.scope.branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                )}
                <input required type="datetime-local" value={evStartAt} onChange={(e) => setEvStartAt(e.target.value)} className="liquid-input h-9 px-3 text-xs" />
                <input value={evVenue} onChange={(e) => setEvVenue(e.target.value)} placeholder="Venue or online meeting link" className="liquid-input h-9 px-3 text-xs" />
                <input value={evRegUrl} onChange={(e) => setEvRegUrl(e.target.value)} placeholder="Registration URL (https://...)" className="liquid-input h-9 px-3 text-xs" />
                <textarea required minLength={20} rows={3} value={evDesc} onChange={(e) => setEvDesc(e.target.value)} placeholder="Event description (min 20 characters)..." className="liquid-input p-3 text-xs" />
                <LiquidButton type="submit" variant="primary" size="sm" loading={busy} className="w-full rounded-full">
                  Publish College Event
                </LiquidButton>
              </form>
            )}

            <div className={cn('liquid-card space-y-3 p-6', perms.event_create || isSuperAdmin ? 'lg:col-span-7' : 'lg:col-span-12')}>
              <h2 className="text-sm font-semibold">Managed College Events ({overview?.events.length ?? 0})</h2>
              {(overview?.events ?? []).length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No college events created yet.</p>
              ) : (
                overview!.events.map((ev) => (
                  <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-xs">
                    <div>
                      <p className="font-semibold text-[var(--text-primary)]">{ev.title}</p>
                      <p className="text-[var(--text-secondary)]">
                        {ev.event_type} · {ev.start_date} · {ev.status}
                        {ev.venue ? ` · ${ev.venue}` : ''}
                      </p>
                    </div>
                    {(perms.event_manage || isSuperAdmin) && (
                      <div className="flex gap-2">
                        {ev.status !== 'published' && (
                          <button type="button" onClick={() => void handleEventLifecycle(ev.id, 'published')} className="rounded-full bg-emerald-600 px-3 py-1 font-semibold text-white">
                            Publish
                          </button>
                        )}
                        {ev.status === 'published' && (
                          <button type="button" onClick={() => void handleEventLifecycle(ev.id, 'cancelled')} className="rounded-full border border-amber-500/40 px-3 py-1 font-semibold text-amber-700 dark:text-amber-300">
                            Cancel
                          </button>
                        )}
                        <button type="button" onClick={() => void handleEventLifecycle(ev.id, 'archived')} className="rounded-full border border-red-500/40 px-3 py-1 font-semibold text-red-600 dark:text-red-300">
                          Archive
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* MODERATION */}
        {tab === 'moderation' && (
          <div className="liquid-card space-y-4 p-6">
            <h2 className="text-sm font-semibold">College Community Moderation Queue</h2>
            {(moderation?.discussions ?? []).length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No discussions in your authorized scope.</p>
            ) : (
              moderation!.discussions.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3.5 text-xs">
                  <div className="max-w-2xl">
                    <p className="font-semibold text-[var(--text-primary)]">{d.title}</p>
                    <p className="line-clamp-2 text-[var(--text-secondary)]">{d.body}</p>
                    {d.is_hidden && (
                      <p className="mt-1 font-mono text-[10px] text-amber-600 dark:text-amber-300">
                        Hidden: {d.moderation_reason || 'Moderated'}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setModalError(null);
                      setModReason('');
                      setPendingMod({
                        discussionId: d.id,
                        title: d.title,
                        action: d.is_hidden ? 'restore' : 'hide',
                      });
                    }}
                    className={cn(
                      'rounded-full border px-3 py-1.5 font-semibold',
                      d.is_hidden
                        ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                        : 'border-red-500/40 text-red-600 dark:text-red-300',
                    )}
                  >
                    {d.is_hidden ? 'Restore Post' : 'Hide Post'}
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* ANNOUNCEMENTS */}
        {tab === 'announcements' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form onSubmit={(e) => void handleCreateAnnouncement(e)} className="liquid-card space-y-3 p-6 lg:col-span-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Megaphone className="h-4 w-4 text-[var(--accent)]" /> Send College Announcement
              </h2>
              {!initialScope.branchId && (overview?.scope.branches.length ?? 0) > 0 && (
                <select value={annBranchId} onChange={(e) => setAnnBranchId(e.target.value)} className="liquid-input h-9 px-3 text-xs">
                  <option value="">All Branches in College</option>
                  {overview!.scope.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              )}
              <input required minLength={4} value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Announcement title" className="liquid-input h-9 px-3 text-xs" />
              <textarea required minLength={10} rows={4} value={annBody} onChange={(e) => setAnnBody(e.target.value)} placeholder="Message for students in your authorized scope..." className="liquid-input p-3 text-xs" />
              <LiquidButton type="submit" variant="primary" size="sm" loading={busy} className="w-full rounded-full">
                Publish Announcement
              </LiquidButton>
            </form>

            <div className="liquid-card space-y-3 p-6 lg:col-span-7">
              <h2 className="text-sm font-semibold">Recent College Announcements ({overview?.announcements.length ?? 0})</h2>
              {(overview?.announcements ?? []).length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No college announcements published yet.</p>
              ) : (
                overview!.announcements.map((a) => (
                  <div key={a.id} className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-xs">
                    <p className="font-semibold text-[var(--text-primary)]">{a.title}</p>
                    <p className="mt-1 text-[var(--text-secondary)]">{a.body}</p>
                    <p className="mt-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                      {new Date(a.published_at).toLocaleString('en-IN')}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Resource Approve/Reject Modal */}
      <AdminConfirmModal
        open={Boolean(pendingReview)}
        title={pendingReview?.action === 'approve' ? 'Approve Resource?' : 'Reject Resource?'}
        description={`Confirm ${pendingReview?.action ?? ''} for "${pendingReview?.item.title ?? ''}". The uploader will receive a notification.`}
        confirmLabel={pendingReview?.action === 'approve' ? 'Approve' : 'Reject'}
        destructive={pendingReview?.action === 'reject'}
        busy={busy}
        reasonRequired={pendingReview?.action === 'reject'}
        reasonValue={reviewReason}
        onReasonChange={setReviewReason}
        errorMessage={modalError}
        onCancel={() => !busy && setPendingReview(null)}
        onConfirm={() => void executeResourceReview()}
      />

      {/* Community Moderation Modal */}
      <AdminConfirmModal
        open={Boolean(pendingMod)}
        title={pendingMod?.action === 'hide' ? 'Hide Discussion Post?' : 'Restore Discussion Post?'}
        description={`Apply moderation action to "${pendingMod?.title ?? ''}".`}
        confirmLabel={pendingMod?.action === 'hide' ? 'Hide Post' : 'Restore'}
        destructive={pendingMod?.action === 'hide'}
        busy={busy}
        reasonRequired
        reasonValue={modReason}
        onReasonChange={setModReason}
        errorMessage={modalError}
        onCancel={() => !busy && setPendingMod(null)}
        onConfirm={() => void executeModeration()}
      />
    </section>
  );
}
