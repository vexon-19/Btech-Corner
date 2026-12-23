'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  EyeOff,
  FileText,
  Lock,
  ShieldAlert,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { LibraryResourceItem, ResourceCategoryOption } from '@/types/resources';
import type { SemesterOption } from '@/types/auth';
import { ACADEMIC_SESSIONS, parseTagsInput, RESOURCE_TYPES } from '@/lib/validations/resource';
import { cn } from '@/lib/utils';

interface MyUploadsManagerProps {
  initialUploads: LibraryResourceItem[];
  categories: ResourceCategoryOption[];
  semesters: SemesterOption[];
}

function formatBytesSimple(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function MyUploadsManager({
  initialUploads,
  categories,
  semesters,
}: MyUploadsManagerProps) {
  const [uploads, setUploads] = useState<LibraryResourceItem[]>(initialUploads);
  const [filter, setFilter] = useState<'all' | 'pending_review' | 'approved' | 'rejected'>('all');
  const [editingItem, setEditingItem] = useState<LibraryResourceItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editCategoryId, setEditCategoryId] = useState(1);
  const [editSemesterId, setEditSemesterId] = useState(1);
  const [editYear, setEditYear] = useState(1);
  const [editResourceType, setEditResourceType] = useState<string>(RESOURCE_TYPES[0]);
  const [editSession, setEditSession] = useState<string>(ACADEMIC_SESSIONS[1]);
  const [editTags, setEditTags] = useState('');
  const [editAllowDownload, setEditAllowDownload] = useState<boolean>(true);
  const [editShowIdentity, setEditShowIdentity] = useState<boolean>(true);
  const [savingEdit, setSavingEdit] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const visibleUploads = uploads.filter((u) => (filter === 'all' ? true : u.status === filter));

  const startEdit = (item: LibraryResourceItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditDescription(item.description);
    setEditSubject(item.subjectName);
    setEditUnit(item.unitLabel ?? '');
    setEditCategoryId(item.categoryId);
    setEditSemesterId(item.semesterNumber);
    setEditYear(item.academicYear);
    setEditResourceType(item.resourceType);
    setEditSession(item.academicSession);
    setEditTags(item.tags.join(', '));
    setEditAllowDownload(item.requestedAllowDownload ?? item.allowDownload);
    setEditShowIdentity(item.requestedShowIdentity ?? item.showIdentity);
    setFeedback(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSavingEdit(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/resources/${editingItem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle,
          description: editDescription,
          categoryId: editCategoryId,
          academicYear: editYear,
          semesterId: editSemesterId,
          subjectName: editSubject,
          unitLabel: editUnit,
          resourceType: editResourceType,
          academicSession: editSession,
          tags: editTags,
          isCollegeWide: editingItem.isCollegeWide,
          allowDownload: editAllowDownload,
          showIdentity: editShowIdentity,
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setFeedback(json.error || 'Could not update upload.');
        setSavingEdit(false);
        return;
      }

      const selectedCategory = categories.find((c) => c.id === editCategoryId);
      const selectedSem = semesters.find((s) => s.number === editSemesterId);

      setUploads((prev) =>
        prev.map((item) =>
          item.id === editingItem.id
            ? {
                ...item,
                title: editTitle,
                description: editDescription,
                subjectName: editSubject,
                unitLabel: editUnit || null,
                categoryId: editCategoryId,
                categoryName: selectedCategory?.name ?? item.categoryName,
                semesterNumber: editSemesterId,
                semesterLabel: selectedSem?.label ?? item.semesterLabel,
                academicYear: editYear,
                resourceType: editResourceType,
                academicSession: editSession,
                tags: parseTagsInput(editTags),
                allowDownload: item.permissionsOverridden ? item.allowDownload : editAllowDownload,
                showIdentity: item.permissionsOverridden ? item.showIdentity : editShowIdentity,
                requestedAllowDownload: item.permissionsOverridden
                  ? item.requestedAllowDownload
                  : editAllowDownload,
                requestedShowIdentity: item.permissionsOverridden
                  ? item.requestedShowIdentity
                  : editShowIdentity,
                status: 'pending_review',
                moderationNotes: null,
              }
            : item,
        ),
      );
      setEditingItem(null);
      setFeedback(json.message || 'Resource updated and queued for review.');
    } catch {
      setFeedback('Network error updating resource.');
    } finally {
      setSavingEdit(false);
    }
  };

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/resources/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setUploads((prev) => prev.filter((item) => item.id !== id));
        setFeedback('Upload deleted successfully.');
      } else {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setFeedback(json.error || 'Could not delete upload.');
      }
    } catch {
      setFeedback('Network error while deleting upload. Please try again.');
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="liquid-card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--glass-stroke)] pb-5">
          <div>
            <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent)]">
              Submission Tracker
            </p>
            <h1 className="mt-2 font-serif text-3xl font-medium text-[var(--text-primary)]">
              My Uploads
            </h1>
          </div>
          <Link
            href="/dashboard/upload"
            className="inline-flex h-10 items-center rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all hover:-translate-y-0.5"
          >
            New Upload
          </Link>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `All (${uploads.length})` },
              {
                id: 'pending_review',
                label: `Pending (${uploads.filter((u) => u.status === 'pending_review').length})`,
              },
              {
                id: 'approved',
                label: `Approved (${uploads.filter((u) => u.status === 'approved').length})`,
              },
              {
                id: 'rejected',
                label: `Rejected (${uploads.filter((u) => u.status === 'rejected').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                'border px-3.5 py-2 font-mono text-[11px] uppercase transition-colors',
                filter === tab.id
                  ? 'rounded-full border-transparent bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] text-[var(--accent-foreground)] shadow-[0_6px_16px_-6px_var(--accent-glow)]'
                  : 'rounded-full border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {feedback && (
          <p className="mt-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-xs text-[var(--text-primary)]">
            {feedback}
          </p>
        )}
      </div>

      {/* Inline Edit Form */}
      {editingItem && (
        <form
          onSubmit={handleSaveEdit}
          className="liquid-panel-strong space-y-4 border-[var(--glass-stroke-accent)] p-6"
        >
          <div className="flex items-center justify-between border-b border-[var(--glass-stroke)] pb-3">
            <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
              Edit Submission (Resets to Pending Review)
            </h2>
            <button
              type="button"
              onClick={() => setEditingItem(null)}
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium">Title</label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="liquid-input mt-1 h-10 w-full px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium">Description</label>
              <textarea
                rows={3}
                required
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="liquid-input mt-1 w-full p-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium">Category</label>
              <select
                value={editCategoryId}
                onChange={(e) => setEditCategoryId(Number(e.target.value))}
                className="liquid-input mt-1 h-10 w-full px-3 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium">Semester</label>
              <select
                value={editSemesterId}
                onChange={(e) => setEditSemesterId(Number(e.target.value))}
                className="liquid-input mt-1 h-10 w-full px-3 text-sm"
              >
                {semesters.map((s) => (
                  <option key={s.id} value={s.number}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium">Subject</label>
              <input
                type="text"
                required
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                className="liquid-input mt-1 h-10 w-full px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium">Unit</label>
              <input
                type="text"
                value={editUnit}
                onChange={(e) => setEditUnit(e.target.value)}
                className="liquid-input mt-1 h-10 w-full px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium">Resource Type</label>
              <select
                value={editResourceType}
                onChange={(e) => setEditResourceType(e.target.value)}
                className="liquid-input mt-1 h-10 w-full px-3 text-sm"
              >
                {RESOURCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium">Academic Session</label>
              <select
                value={editSession}
                onChange={(e) => setEditSession(e.target.value)}
                className="liquid-input mt-1 h-10 w-full px-3 text-sm"
              >
                {ACADEMIC_SESSIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium">Tags (comma separated)</label>
              <input
                type="text"
                value={editTags}
                onChange={(e) => setEditTags(e.target.value)}
                className="liquid-input mt-1 h-10 w-full px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium">Download Permission</label>
              <select
                value={editAllowDownload ? 'yes' : 'no'}
                disabled={Boolean(editingItem.permissionsOverridden)}
                onChange={(e) => setEditAllowDownload(e.target.value === 'yes')}
                className="liquid-input mt-1 h-10 w-full px-3 text-sm disabled:opacity-60"
              >
                <option value="yes">Yes — Allow Student Downloads</option>
                <option value="no">No — Preview Only</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium">Public Identity Visibility</label>
              <select
                value={editShowIdentity ? 'yes' : 'no'}
                disabled={Boolean(editingItem.permissionsOverridden)}
                onChange={(e) => setEditShowIdentity(e.target.value === 'yes')}
                className="liquid-input mt-1 h-10 w-full px-3 text-sm disabled:opacity-60"
              >
                <option value="yes">Yes — Show My Contributor Name</option>
                <option value="no">No — Show as Anonymous Contributor</option>
              </select>
            </div>

            {editingItem.permissionsOverridden && (
              <p className="sm:col-span-2 text-xs text-amber-600 dark:text-amber-300">
                Permission flags were locked by an administrator policy override
                {editingItem.permissionsOverrideReason
                  ? `: ${editingItem.permissionsOverrideReason}`
                  : '.'}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={savingEdit}
            className="inline-flex h-10 items-center rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)]"
          >
            {savingEdit ? 'Saving...' : 'Save & Re-submit for Review'}
          </button>
        </form>
      )}

      {/* List */}
      {visibleUploads.length === 0 ? (
        <div className="liquid-card p-10 text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] transition-transform duration-200 hover:scale-110">
            <FileText className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
            No uploads in this view
          </h2>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            Share lecture notes, PYQs, or lab manuals with your branch to earn verified
            contributor credit.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleUploads.map((item) => {
            const StatusIcon =
              item.status === 'approved'
                ? CheckCircle2
                : item.status === 'rejected'
                  ? XCircle
                  : Clock;

            return (
              <article key={item.id} className="liquid-card liquid-card-hover p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase',
                          item.status === 'approved'
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : item.status === 'rejected'
                              ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                              : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
                        )}
                      >
                        <StatusIcon className="h-3 w-3" aria-hidden="true" />
                        <span>{item.status.replace('_', ' ')}</span>
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                        {item.allowDownload ? (
                          <Download className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                        )}
                        <span>{item.allowDownload ? 'Downloads Allowed' : 'Preview Only'}</span>
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                        {item.showIdentity ? (
                          <UserCheck className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                        ) : (
                          <EyeOff className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                        )}
                        <span>{item.showIdentity ? 'Identity Public' : 'Anonymous Publicly'}</span>
                      </span>

                      {item.permissionsOverridden && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] uppercase text-amber-700 dark:text-amber-300">
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          <span>Admin Override</span>
                        </span>
                      )}
                    </div>

                    <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                      {item.categoryName} · {item.semesterLabel} · {formatBytesSimple(item.fileSizeBytes)}
                    </p>

                    <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                      {item.title}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {item.subjectName} {item.unitLabel ? `· ${item.unitLabel}` : ''} ·{' '}
                      {item.academicSession}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/resources/${item.id}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Preview</span>
                    </Link>

                    {item.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/8 px-3.5 text-xs font-medium text-red-600 hover:border-red-500/50 disabled:opacity-50 dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{deletingId === item.id ? 'Deleting...' : 'Delete'}</span>
                    </button>
                  </div>
                </div>

                {item.permissionsOverridden && item.permissionsOverrideReason && (
                  <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-2.5 text-xs text-[var(--text-primary)]">
                    <strong className="font-semibold">Administrator permission policy note:</strong>{' '}
                    {item.permissionsOverrideReason}
                  </div>
                )}

                {item.status === 'rejected' && item.moderationNotes && (
                  <div className="mt-4 border-l-2 border-red-500 bg-red-500/5 px-4 py-2.5 text-xs text-[var(--text-primary)]">
                    <strong className="font-semibold">Moderation feedback:</strong>{' '}
                    {item.moderationNotes}
                  </div>
                )}

                {item.status === 'approved' && (
                  <div className="mt-4 flex gap-6 border-t border-[var(--glass-stroke)] pt-3 font-mono text-[11px] text-[var(--text-secondary)]">
                    <span>{item.downloadCount} downloads</span>
                    <span>{item.helpfulCount} helpful votes</span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {confirmDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm upload deletion"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div className="liquid-card w-full max-w-md space-y-4 p-6">
            <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
              Delete Upload Permanently?
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              This removes the uploaded file from private storage and deletes its listing. This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => setConfirmDeleteId(null)}
                className="inline-flex h-9 items-center rounded-full border border-[var(--glass-stroke)] px-4 text-xs font-medium text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => void handleDelete(confirmDeleteId)}
                className="inline-flex h-9 items-center rounded-full bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deletingId ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
