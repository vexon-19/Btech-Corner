'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { AnimatePresence } from 'framer-motion';
import { AlertTriangle, Bell, CheckCheck, RotateCcw, Trash2 } from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { SwipeableNotificationItem } from '@/components/notifications/SwipeableNotificationItem';
import {
  NOTIFICATIONS_UPDATED_EVENT,
  notifyNotificationsUpdated,
  type NotificationVisualItem,
} from '@/lib/notification-events';

interface UndoToastState {
  text: string;
  ids?: string[];
  snapshot?: NotificationVisualItem[];
  type: 'info' | 'err';
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationVisualItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  const mounted = typeof document !== 'undefined';

  const showToast = useCallback((next: UndoToastState, durationMs = 6500) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setUndoToast(next);
    toastTimerRef.current = setTimeout(() => setUndoToast(null), durationMs);
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) {
        if (res.status !== 401) {
          setLoadError('Could not load notifications.');
        }
        return;
      }
      const json = (await res.json()) as {
        notifications?: NotificationVisualItem[];
        unreadCount?: number;
      };
      const all = json.notifications ?? [];
      setItems(all.slice(0, 8));
      setUnreadCount(typeof json.unreadCount === 'number' ? json.unreadCount : all.filter((i) => !i.isRead).length);
      setLoadError(null);
    } catch {
      setLoadError('Network issue loading alerts.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadInitial = () => {
      fetch('/api/notifications', { cache: 'no-store' })
        .then(async (res) => {
          if (!active || !res.ok) return;
          const json = (await res.json()) as {
            notifications?: NotificationVisualItem[];
            unreadCount?: number;
          };
          if (active) {
            const all = json.notifications ?? [];
            setItems(all.slice(0, 8));
            setUnreadCount(
              typeof json.unreadCount === 'number'
                ? json.unreadCount
                : all.filter((i) => !i.isRead).length,
            );
            setLoadError(null);
          }
        })
        .catch(() => {});
    };

    loadInitial();
    const timer = setInterval(loadInitial, 60_000);
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, loadInitial);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, loadInitial);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (confirmClearAll) return;
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmClearAll) {
          if (!busy) setConfirmClearAll(false);
        } else {
          setOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [busy, confirmClearAll, open]);

  const markAllRead = async () => {
    const prevItems = items;
    const prevUnread = unreadCount;
    setItems((prev) => prev.map((i) => ({ ...i, isRead: true })));
    setUnreadCount(0);
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAllRead: true }),
      });
      if (!res.ok) {
        setItems(prevItems);
        setUnreadCount(prevUnread);
        showToast({ type: 'err', text: 'Could not mark notifications read.' }, 4000);
        return;
      }
      notifyNotificationsUpdated();
    } catch {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      showToast({ type: 'err', text: 'Network error updating notifications.' }, 4000);
    }
  };

  const handleOpenItem = (item: NotificationVisualItem) => {
    setOpen(false);
    if (!item.isRead) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, isRead: true } : i)));
      setUnreadCount((c) => Math.max(0, c - 1));
      void fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      }).then(() => notifyNotificationsUpdated());
    }
  };

  const handleDismiss = async (target: NotificationVisualItem) => {
    const prevItems = items;
    const prevUnread = unreadCount;
    setItems((prev) => prev.filter((i) => i.id !== target.id));
    if (!target.isRead) {
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'dismiss', id: target.id }),
      });
      if (!res.ok) {
        setItems(prevItems);
        setUnreadCount(prevUnread);
        showToast({ type: 'err', text: 'Could not clear notification.' }, 4000);
        return;
      }
      notifyNotificationsUpdated();
      showToast({
        type: 'info',
        text: 'Notification cleared.',
        ids: [target.id],
        snapshot: prevItems,
      });
    } catch {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      showToast({ type: 'err', text: 'Network error clearing notification.' }, 4000);
    }
  };

  const handleClearAllConfirm = async () => {
    setBusy(true);
    const prevItems = items;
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
        showToast({ type: 'err', text: json.error || 'Could not clear notifications.' }, 4500);
        return;
      }
      setConfirmClearAll(false);
      setItems([]);
      setUnreadCount(0);
      notifyNotificationsUpdated();
      showToast({
        type: 'info',
        text: `Cleared ${json.clearedCount ?? prevItems.length} notification${(json.clearedCount ?? prevItems.length) === 1 ? '' : 's'}.`,
        ids: json.dismissedIds ?? [],
        snapshot: prevItems,
      });
    } catch {
      showToast({ type: 'err', text: 'Network error while clearing notifications.' }, 4500);
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    if (!undoToast?.ids?.length) return;
    const idsToRestore = undoToast.ids;
    setUndoToast(null);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore', ids: idsToRestore }),
      });
      if (!res.ok) {
        showToast({ type: 'err', text: 'Could not undo dismissal.' }, 4000);
        return;
      }
      await fetchNotifications();
      notifyNotificationsUpdated();
    } catch {
      showToast({ type: 'err', text: 'Network error restoring notifications.' }, 4000);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) void fetchNotifications();
        }}
        aria-expanded={open}
        aria-label={`Notifications (${unreadCount} unread)`}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-primary)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="liquid-panel-strong fixed inset-x-3 top-[max(4.75rem,calc(env(safe-area-inset-top)+4.25rem))] z-50 overflow-hidden rounded-2xl border border-[var(--glass-stroke)] shadow-xl sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-[340px]">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--glass-stroke)] px-4 py-2.5">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Notifications{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </span>
            <div className="flex items-center gap-2.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--accent)] hover:underline"
                >
                  <CheckCheck className="h-3 w-3" aria-hidden="true" /> Read all
                </button>
              )}
              {items.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-red-500/12 hover:text-red-600 dark:hover:text-red-300"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" /> Clear All
                </button>
              )}
            </div>
          </div>

          {loadError && (
            <div className="flex items-center gap-1.5 border-b border-red-500/20 bg-red-500/8 px-4 py-2 text-[11px] text-red-700 dark:text-red-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          )}

          <div
            role="list"
            aria-label="Recent notifications"
            className="max-h-80 overflow-y-auto divide-y divide-[var(--glass-stroke)]/50"
          >
            {items.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--text-muted)]">
                You’re all caught up! No active notifications.
              </p>
            ) : (
              <AnimatePresence initial={false}>
                {items.map((n) => (
                  <SwipeableNotificationItem
                    key={n.id}
                    item={n}
                    compact
                    onDismiss={(item) => void handleDismiss(item)}
                    onOpen={handleOpenItem}
                  />
                ))}
              </AnimatePresence>
            )}
          </div>

          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-[var(--glass-stroke)] py-2 text-center text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--glass-surface-subtle)]"
          >
            View All &amp; Preferences
          </Link>
        </div>
      )}

      {/* Viewport-anchored confirmation modal & Undo toast */}
      {mounted &&
        createPortal(
          <>
            <AdminConfirmModal
              open={confirmClearAll}
              title="Clear All Notifications?"
              description="This will remove all active notifications from your inbox. Other students' notifications are never affected, and you can undo right after clearing."
              confirmLabel="Clear All"
              destructive
              busy={busy}
              onCancel={() => !busy && setConfirmClearAll(false)}
              onConfirm={() => void handleClearAllConfirm()}
            />

            {undoToast && (
              <div
                role="status"
                aria-live="polite"
                className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-[70] flex w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[var(--glass-stroke-accent)] bg-slate-950/92 px-4 py-2.5 text-xs font-medium text-white shadow-xl backdrop-blur-xl sm:bottom-6 sm:w-auto sm:rounded-full"
              >
                <span>{undoToast.text}</span>
                {undoToast.ids && undoToast.ids.length > 0 && (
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
          </>,
          document.body,
        )}
    </div>
  );
}
