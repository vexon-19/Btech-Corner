'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Briefcase, Calendar, Check, RefreshCw, X } from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { LiquidButton } from '@/components/ui/LiquidButton';

interface AdminEventRow {
  id: string;
  title: string;
  event_type: string;
  organizer_name: string;
  visibility?: string;
  city_name: string;
  state_name: string;
  start_date: string;
  status?: string;
  moderation_status: string;
}

interface AdminOppRow {
  id: string;
  title: string;
  opportunity_type: string;
  organization_name: string;
  work_mode: string;
  deadline: string | null;
  moderation_status: string;
}

type PendingEventAction =
  | { entity: 'event'; id: string; title: string; status: 'cancelled' | 'archived' }
  | { entity: 'opportunity'; id: string; title: string; moderationStatus: 'rejected' };

export function AdminEventsClient({ isSuperAdmin = false }: { isSuperAdmin?: boolean }) {
  const [events, setEvents] = useState<AdminEventRow[]>([]);
  const [opps, setOpps] = useState<AdminOppRow[]>([]);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<PendingEventAction | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/admin/events', { cache: 'no-store' });
      const json = (await res.json()) as {
        events?: AdminEventRow[];
        opportunities?: AdminOppRow[];
        schemaMissing?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setLoadError(json.error || 'Could not load events and opportunities.');
        return;
      }
      setEvents(json.events ?? []);
      setOpps(json.opportunities ?? []);
      setSchemaMissing(Boolean(json.schemaMissing));
    } catch {
      setLoadError('Network error while loading events. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/admin/events', { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json()) as {
          events?: AdminEventRow[];
          opportunities?: AdminOppRow[];
          schemaMissing?: boolean;
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setLoadError(json.error || 'Could not load events and opportunities.');
          return;
        }
        setEvents(json.events ?? []);
        setOpps(json.opportunities ?? []);
        setSchemaMissing(Boolean(json.schemaMissing));
      })
      .catch(() => {
        if (active) setLoadError('Network error while loading events. Please retry.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const actEvent = async (id: string, status: 'published' | 'cancelled' | 'archived') => {
    setActionError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/admin/events', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: 'event', id, status }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(json.error || 'Only Super Admin may manage events.');
        return;
      }
      setConfirmAction(null);
      showToast(`Event marked ${status}.`);
      await load();
    } catch {
      setActionError('Network error while updating event.');
    } finally {
      setBusy(false);
    }
  };

  const actOpp = async (id: string, moderationStatus: 'approved' | 'rejected') => {
    setActionError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/admin/events', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: 'opportunity', id, moderationStatus }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(json.error || 'Action denied.');
        return;
      }
      setConfirmAction(null);
      showToast(`Opportunity marked ${moderationStatus}.`);
      await load();
    } catch {
      setActionError('Network error while updating opportunity.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="status"
          className="fixed left-4 right-4 bottom-24 z-50 rounded-full border border-[var(--accent-border)] bg-[var(--glass-surface-strong)] px-4 py-2 text-center text-xs font-medium shadow-lg backdrop-blur-xl sm:left-auto sm:right-6 sm:w-auto sm:text-left"
        >
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-medium text-[var(--text-primary)]">
            Events &amp; Opportunities Moderation
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Manage campus and All-India events (Super Admin) and review student opportunities.
          </p>
        </div>
        <LiquidButton
          variant="secondary"
          size="sm"
          disabled={loading}
          onClick={() => void load()}
          className="rounded-full"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </LiquidButton>
      </div>

      {schemaMissing && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
          Apply <code>0014_all_india_network.sql</code> to enable Events &amp; Opportunities moderation.
        </div>
      )}

      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {loadError}
          </span>
          <button type="button" onClick={() => void load()} className="rounded-full border border-current/30 px-3 py-1 font-semibold">
            Retry
          </button>
        </div>
      )}

      {actionError && (
        <div role="alert" className="rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300">
          {actionError}
        </div>
      )}

      <div className="liquid-card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Calendar className="h-4 w-4 text-[var(--accent)]" /> Events ({events.length}) — Super Admin control
          </h2>
          {!isSuperAdmin && (
            <span className="rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
              View only · Super Admin required
            </span>
          )}
        </div>
        {loading ? (
          <div className="space-y-2">
            <div className="liquid-skeleton h-14 rounded-xl" />
            <div className="liquid-skeleton h-14 rounded-xl" />
          </div>
        ) : events.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No official events created yet.</p>
        ) : (
          events.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-xs"
            >
              <div>
                <p className="font-semibold text-[var(--text-primary)]">{ev.title}</p>
                <p className="text-[var(--text-secondary)]">
                  {ev.organizer_name} · {ev.visibility || 'college'} · {ev.city_name}, {ev.state_name} · {ev.start_date} · {ev.status || ev.moderation_status}
                </p>
              </div>
              {isSuperAdmin ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void actEvent(ev.id, 'published')}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    <Check className="h-3 w-3" /> Publish
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setConfirmAction({ entity: 'event', id: ev.id, title: ev.title, status: 'cancelled' })
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 px-3 py-1 font-semibold text-amber-700 hover:bg-amber-500/10 disabled:opacity-60 dark:text-amber-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setConfirmAction({ entity: 'event', id: ev.id, title: ev.title, status: 'archived' })
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-red-500/40 px-3 py-1 font-semibold text-red-600 hover:bg-red-500/10 disabled:opacity-60 dark:text-red-300"
                  >
                    <X className="h-3 w-3" /> Archive
                  </button>
                </div>
              ) : (
                <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface)] px-2.5 py-1 text-[10px] font-medium text-[var(--text-muted)]">
                  Read-only
                </span>
              )}
            </div>
          ))
        )}
      </div>

      <div className="liquid-card space-y-3 p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Briefcase className="h-4 w-4 text-[var(--accent)]" /> Opportunities ({opps.length})
        </h2>
        {loading ? (
          <div className="space-y-2">
            <div className="liquid-skeleton h-14 rounded-xl" />
          </div>
        ) : opps.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No opportunity submissions yet.</p>
        ) : (
          opps.map((o) => (
            <div
              key={o.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-xs"
            >
              <div>
                <p className="font-semibold text-[var(--text-primary)]">{o.title}</p>
                <p className="text-[var(--text-secondary)]">
                  {o.organization_name} · {o.opportunity_type} · {o.work_mode} · {o.moderation_status}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void actOpp(o.id, 'approved')}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  <Check className="h-3 w-3" /> Approve
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmAction({
                      entity: 'opportunity',
                      id: o.id,
                      title: o.title,
                      moderationStatus: 'rejected',
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-red-500/40 px-3 py-1 font-semibold text-red-600 hover:bg-red-500/10 disabled:opacity-60 dark:text-red-300"
                >
                  <X className="h-3 w-3" /> Reject
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <AdminConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction?.entity === 'event'
            ? confirmAction.status === 'cancelled'
              ? 'Cancel Campus Event?'
              : 'Archive Campus Event?'
            : 'Reject Opportunity?'
        }
        description={
          confirmAction
            ? `Confirm changing "${confirmAction.title}" status. This update is recorded in audit logs.`
            : ''
        }
        confirmLabel="Confirm"
        destructive
        busy={busy}
        errorMessage={actionError}
        onCancel={() => !busy && setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.entity === 'event') {
            void actEvent(confirmAction.id, confirmAction.status);
          } else {
            void actOpp(confirmAction.id, 'rejected');
          }
        }}
      />
    </div>
  );
}
