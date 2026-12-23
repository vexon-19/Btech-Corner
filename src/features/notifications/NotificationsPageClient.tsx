'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { AlertTriangle, Bell, CheckCheck, RotateCcw, Save, Trash2 } from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { SwipeableNotificationItem } from '@/components/notifications/SwipeableNotificationItem';
import {
  NOTIFICATIONS_UPDATED_EVENT,
  notifyNotificationsUpdated,
  type NotificationVisualItem,
} from '@/lib/notification-events';
import type { NotificationPreferenceSettings } from '@/types/auth';

interface ToastState {
  text: string;
  ids?: string[];
  type: 'info' | 'err';
}

export function NotificationsPageClient({
  initialItems,
  initialPrefs,
}: {
  initialItems: NotificationVisualItem[];
  initialPrefs: NotificationPreferenceSettings;
}) {
  const [items, setItems] = useState<NotificationVisualItem[]>(initialItems);
  const [prefs, setPrefs] = useState(initialPrefs);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((next: ToastState, durationMs = 7000) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast(next);
    timerRef.current = setTimeout(() => setToast(null), durationMs);
  }, []);

  const refreshFromServer = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const json = (await res.json()) as { notifications?: NotificationVisualItem[] };
      if (json.notifications) {
        setItems(json.notifications);
      }
    } catch {
      // Keep current list on transient offline state
    }
  }, []);

  useEffect(() => {
    const onSync = () => {
      void refreshFromServer();
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, onSync);
    return () => {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, onSync);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [refreshFromServer]);

  useEffect(() => {
    if (!confirmClearAll) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        setConfirmClearAll(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, confirmClearAll]);

  const unreadCount = items.filter((i) => !i.isRead).length;

  const handleMarkAll = async () => {
    setError(null);
    const prev = items;
    setItems((cur) => cur.map((i) => ({ ...i, isRead: true })));
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAllRead: true }),
      });
      if (!res.ok) {
        setItems(prev);
        setError('Could not mark notifications as read.');
        return;
      }
      notifyNotificationsUpdated();
      showToast({ type: 'info', text: 'All notifications marked read.' }, 3500);
    } catch {
      setItems(prev);
      setError('Network error while marking notifications read.');
    }
  };

  const handleOpenItem = (item: NotificationVisualItem) => {
    if (!item.isRead) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, isRead: true } : i)));
      void fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      }).then(() => notifyNotificationsUpdated());
    }
  };

  const handleDismiss = async (target: NotificationVisualItem) => {
    setError(null);
    const prev = items;
    setItems((cur) => cur.filter((i) => i.id !== target.id));
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'dismiss', id: target.id }),
      });
      const json = (await res.json()) as { error?: string; dismissedIds?: string[] };
      if (!res.ok) {
        setItems(prev);
        setError(json.error || 'Could not clear notification.');
        return;
      }
      notifyNotificationsUpdated();
      showToast({
        type: 'info',
        text: 'Notification cleared.',
        ids: json.dismissedIds?.length ? json.dismissedIds : [target.id],
      });
    } catch {
      setItems(prev);
      setError('Network error while clearing notification.');
    }
  };

  const handleClearAllConfirm = async () => {
    setBusy(true);
    setError(null);
    const prev = items;
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear_all' }),
      });
      const json = (await res.json()) as {
        clearedCount?: number;
        dismissedIds?: string[];
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || 'Could not clear notifications.');
        return;
      }
      setConfirmClearAll(false);
      setItems([]);
      notifyNotificationsUpdated();
      const count = json.clearedCount ?? prev.length;
      showToast({
        type: 'info',
        text: `Cleared ${count} notification${count === 1 ? '' : 's'}.`,
        ids: json.dismissedIds ?? [],
      });
    } catch {
      setError('Network error while clearing all notifications.');
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    if (!toast?.ids?.length) return;
    const idsToRestore = toast.ids;
    setToast(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    setError(null);
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore', ids: idsToRestore }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Could not restore notification(s).');
        return;
      }
      await refreshFromServer();
      notifyNotificationsUpdated();
    } catch {
      setError('Network error while restoring notification(s).');
    }
  };

  const handleSavePrefs = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prefs),
      });
      const json = (await res.json()) as { error?: string };
      showToast(
        {
          type: res.ok ? 'info' : 'err',
          text: res.ok ? 'Notification preferences saved.' : json.error || 'Could not save.',
        },
        3500,
      );
    } catch {
      setError('Network error while saving preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-50 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-full border border-[var(--glass-stroke-accent)] bg-slate-950/92 px-4 py-2.5 text-xs font-medium text-white shadow-xl backdrop-blur-xl"
        >
          <span>{toast.text}</span>
          {toast.ids && toast.ids.length > 0 && (
            <button
              type="button"
              onClick={() => void handleUndo()}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition-colors hover:bg-white/25"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Undo</span>
            </button>
          )}
        </div>
      )}

      <div className="space-y-4 lg:col-span-2">
        <div className="liquid-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              {unreadCount} unread · {items.length} total
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Swipe left or use Clear to dismiss individual alerts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAll()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent)] transition-colors hover:border-[var(--accent)]"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" /> Mark All Read
              </button>
            )}
            {items.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-500/35 px-3.5 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500/12 disabled:opacity-60 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Clear All
              </button>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {items.length === 0 ? (
          <div className="liquid-card p-10 text-center">
            <Bell className="mx-auto h-7 w-7 text-[var(--accent)]" aria-hidden="true" />
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              You’re all caught up! Activity from follows, likes, comments, teams, and events will
              appear here.
            </p>
          </div>
        ) : (
          <div role="list" aria-label="Notifications list" className="space-y-2.5">
            <AnimatePresence initial={false}>
              {items.map((n) => (
                <SwipeableNotificationItem
                  key={n.id}
                  item={n}
                  onDismiss={(item) => void handleDismiss(item)}
                  onOpen={handleOpenItem}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <div className="liquid-card h-fit space-y-4 p-5 lg:col-span-1">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Notification Preferences
        </h2>
        {(
          [
            { key: 'follows', label: 'New followers' },
            { key: 'engagement', label: 'Likes, comments & replies' },
            { key: 'teams', label: 'Team invites & join requests' },
            { key: 'college', label: 'College announcements & updates' },
            { key: 'events', label: 'Hackathons, events & opportunities' },
          ] as const
        ).map((row) => (
          <label key={row.key} className="flex cursor-pointer items-center justify-between text-xs">
            <span className="text-[var(--text-primary)]">{row.label}</span>
            <input
              type="checkbox"
              checked={prefs[row.key]}
              onChange={(e) => setPrefs((prev) => ({ ...prev, [row.key]: e.target.checked }))}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>
        ))}
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSavePrefs()}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] text-xs font-semibold text-[var(--accent-foreground)] transition-opacity hover:opacity-95 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </div>

      <AdminConfirmModal
        open={confirmClearAll}
        title="Clear All Notifications?"
        description="This will remove all active notifications from your inbox without affecting other users. You can undo right after clearing."
        confirmLabel="Clear All"
        destructive
        busy={busy}
        onCancel={() => !busy && setConfirmClearAll(false)}
        onConfirm={() => void handleClearAllConfirm()}
      />
    </div>
  );
}
