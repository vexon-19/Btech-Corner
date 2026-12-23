'use client';

import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Edit3,
  Globe,
  Loader2,
  Megaphone,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { deduplicateBranches } from '@/lib/branch-utils';
import { cn } from '@/lib/utils';
import type { AdminAnnouncementItem } from '@/types/admin';
import type { BranchOption, SemesterOption } from '@/types/auth';

function formatDate(iso: string | null): string {
  if (!iso) return 'No expiry';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16);
  }
}

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AdminAnnouncementsView({
  initialAnnouncements,
  branches,
  semesters,
}: {
  initialAnnouncements: AdminAnnouncementItem[];
  branches: BranchOption[];
  semesters: SemesterOption[];
}) {
  const [announcements, setAnnouncements] =
    useState<AdminAnnouncementItem[]>(initialAnnouncements);

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [branchId, setBranchId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] =
    useState<AdminAnnouncementItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'published' | 'draft' | 'expired'
  >('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const refreshAnnouncements = async () => {
    setNowMs(Date.now());
    try {
      const res = await fetch('/api/admin/announcements', { cache: 'no-store' });
      if (!res.ok) {
        setToast({ type: 'err', text: 'Could not refresh announcements list.' });
        return;
      }
      const json = (await res.json()) as {
        announcements: AdminAnnouncementItem[];
      };
      setAnnouncements(json.announcements);
    } catch {
      setToast({ type: 'err', text: 'Network error while refreshing announcements.' });
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setTitle('');
    setBody('');
    setBranchId('');
    setSemesterId('');
    setExpiresAt('');
    setIsPublished(true);
    setComposerOpen(true);
  };

  const openEdit = (item: AdminAnnouncementItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setBody(item.body);
    setBranchId(item.branchId ?? '');
    setSemesterId(item.semesterId ? String(item.semesterId) : '');
    setExpiresAt(toLocalDatetimeInput(item.expiresAt));
    setIsPublished(item.isPublished);
    setComposerOpen(true);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        body: body.trim(),
        branchId: branchId || null,
        semesterId: semesterId ? Number(semesterId) : null,
        isPublished,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      };

      const url = editingId
        ? `/api/admin/announcements/${encodeURIComponent(editingId)}`
        : '/api/admin/announcements';
      const method = editingId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setToast({
          type: 'err',
          text: data.error || 'Could not save announcement.',
        });
        return;
      }

      await refreshAnnouncements();
      setComposerOpen(false);
      setToast({
        type: 'ok',
        text:
          data.message ||
          (editingId ? 'Announcement updated.' : 'Announcement created.'),
      });
    } catch {
      setToast({
        type: 'err',
        text: 'Network error while saving announcement.',
      });
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (item: AdminAnnouncementItem) => {
    const nextPublished = !item.isPublished;
    try {
      const res = await fetch(
        `/api/admin/announcements/${encodeURIComponent(item.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isPublished: nextPublished }),
        }
      );
      if (!res.ok) {
        setToast({ type: 'err', text: 'Failed to toggle publication status.' });
        return;
      }
      setAnnouncements((prev) =>
        prev.map((a) =>
          a.id === item.id ? { ...a, isPublished: nextPublished } : a
        )
      );
      setToast({
        type: 'ok',
        text: nextPublished
          ? 'Announcement published.'
          : 'Announcement unpublished (saved as draft).',
      });
    } catch {
      setToast({ type: 'err', text: 'Network error toggling publication.' });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/admin/announcements/${encodeURIComponent(deleteTarget.id)}`,
        { method: 'DELETE' }
      );
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setToast({
          type: 'err',
          text: data.error || 'Failed to delete announcement.',
        });
        return;
      }
      setAnnouncements((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      setDeleteTarget(null);
      setToast({ type: 'ok', text: data.message || 'Announcement deleted.' });
    } catch {
      setToast({ type: 'err', text: 'Network error deleting announcement.' });
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    return announcements.filter((item) => {
      const expired =
        Boolean(item.expiresAt) && Date.parse(item.expiresAt as string) < nowMs;
      if (statusFilter === 'published' && (!item.isPublished || expired)) {
        return false;
      }
      if (statusFilter === 'draft' && item.isPublished) return false;
      if (statusFilter === 'expired' && !expired) return false;
      return true;
    });
  }, [announcements, nowMs, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
            Campus Broadcasts
          </p>
          <h2 className="font-serif text-2xl font-normal text-[var(--text-primary)]">
            Announcements & Targeted Notices
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          <LiquidButton
            type="button"
            variant="primary"
            size="sm"
            onClick={openCreate}
            className="rounded-full"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Announcement</span>
          </LiquidButton>
        </div>
      </div>

      {/* Composer Panel */}
      {composerOpen && (
        <form
          onSubmit={handleSave}
          className="liquid-panel-strong space-y-4 p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-serif text-xl font-normal text-[var(--text-primary)]">
              {editingId ? 'Edit Announcement' : 'Create Announcement'}
            </h3>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              aria-label="Close composer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--glass-stroke)] text-[var(--text-secondary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                Headline *
              </label>
              <input
                type="text"
                required
                minLength={4}
                maxLength={180}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Mid-Semester Exam Schedule & Question Bank Live"
                className="liquid-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                Announcement Body *
              </label>
              <textarea
                rows={4}
                required
                minLength={10}
                maxLength={3000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write clear, actionable notice details for students..."
                className="liquid-input p-3.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                Target Branch
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="liquid-input px-3 py-2.5 text-xs"
              >
                <option value="">Platform-wide (All Branches)</option>
                {deduplicateBranches(branches).map((b) => (
                  <option key={b.key} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                Target Semester
              </label>
              <select
                value={semesterId}
                onChange={(e) => setSemesterId(e.target.value)}
                className="liquid-input px-3 py-2.5 text-xs"
              >
                <option value="">All Semesters</option>
                {semesters.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                Expiry Date & Time (Optional)
              </label>
              <input
                type="datetime-local"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="liquid-input px-3 py-2 text-xs"
              />
            </div>

            <div className="flex items-end pb-1">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span>Publish immediately to student dashboards</span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)]"
            >
              Cancel
            </button>
            <LiquidButton
              type="submit"
              variant="primary"
              size="sm"
              loading={saving}
              className="rounded-full"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>{editingId ? 'Save Changes' : 'Publish Announcement'}</span>
            </LiquidButton>
          </div>
        </form>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'All Notices' },
            { id: 'published', label: 'Live & Active' },
            { id: 'draft', label: 'Unpublished Drafts' },
            { id: 'expired', label: 'Expired' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all',
              statusFilter === tab.id
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Announcements List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="liquid-panel p-10 text-center text-xs text-[var(--text-secondary)]">
            No announcements found in this view.
          </div>
        ) : (
          filtered.map((item) => {
            const isExpired =
              Boolean(item.expiresAt) &&
              Date.parse(item.expiresAt as string) < nowMs;
            return (
              <div
                key={item.id}
                className="liquid-panel flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-start"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
                        isExpired
                          ? 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                          : item.isPublished
                            ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-muted)]'
                      )}
                    >
                      {isExpired
                        ? 'Expired'
                        : item.isPublished
                          ? 'Published'
                          : 'Draft'}
                    </span>

                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      <Globe className="h-3 w-3" aria-hidden="true" />
                      {item.branchName ?? 'All Branches'}
                      {item.semesterLabel ? ` · ${item.semesterLabel}` : ''}
                    </span>
                  </div>

                  <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                    <Megaphone
                      className="h-4 w-4 shrink-0 text-[var(--accent)]"
                      aria-hidden="true"
                    />
                    <span>{item.title}</span>
                  </h3>

                  <p className="whitespace-pre-line text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.body}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                    <span>Author: {item.createdByName}</span>
                    <span>Published: {formatDate(item.publishedAt)}</span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3 w-3" aria-hidden="true" />
                      Expires: {formatDate(item.expiresAt)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                  <button
                    type="button"
                    onClick={() => togglePublish(item)}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.isPublished ? 'Unpublish' : 'Publish'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)]"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="inline-flex items-center gap-1 rounded-full border border-red-500/35 bg-red-500/12 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-500/20 dark:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title ?? ''}"?`}
        description="Removing this announcement deletes it from student dashboards immediately and records the deletion in the audit trail."
        confirmLabel="Delete Announcement"
        destructive
        busy={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
