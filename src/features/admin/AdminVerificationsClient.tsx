'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, BadgeCheck, Check, RefreshCw, X } from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { LiquidButton } from '@/components/ui/LiquidButton';

interface VerificationReqRow {
  id: string;
  user_id: string;
  method: string;
  institutional_email: string | null;
  document_name: string | null;
  notes: string;
  status: string;
  created_at: string;
  profiles?: { full_name: string; username?: string | null } | null;
  colleges?: { short_name: string } | null;
}

export function AdminVerificationsClient() {
  const [rows, setRows] = useState<VerificationReqRow[]>([]);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    row: VerificationReqRow;
    status: 'approved' | 'rejected';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);

  const showToast = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 3500);
  };

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/admin/verifications', { cache: 'no-store' });
      const json = (await res.json()) as {
        requests?: VerificationReqRow[];
        schemaMissing?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setLoadError(json.error || 'Could not load verification requests.');
        return;
      }
      setRows(json.requests ?? []);
      setSchemaMissing(Boolean(json.schemaMissing));
    } catch {
      setLoadError('Network error while loading verification requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/admin/verifications', { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json()) as {
          requests?: VerificationReqRow[];
          schemaMissing?: boolean;
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setLoadError(json.error || 'Could not load verification requests.');
          return;
        }
        setRows(json.requests ?? []);
        setSchemaMissing(Boolean(json.schemaMissing));
      })
      .catch(() => {
        if (active) setLoadError('Network error while loading verification requests.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const executeReview = async () => {
    if (!pendingAction) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await fetch('/api/admin/verifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: pendingAction.row.id,
          status: pendingAction.status,
          reviewNote: reviewNote.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setModalError(json.error || 'Verification update failed.');
        return;
      }
      const nextStatus = pendingAction.status;
      setPendingAction(null);
      setReviewNote('');
      showToast(`Verification request marked ${nextStatus}.`);
      await load();
    } catch {
      setModalError('Network error while updating verification request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="status"
          className={`fixed right-5 bottom-6 z-50 rounded-full border px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-xl ${
            toast.type === 'err'
              ? 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300'
              : 'border-[var(--accent-border)] bg-[var(--glass-surface-strong)] text-[var(--text-primary)]'
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-medium text-[var(--text-primary)]">
            Student Verification Reviews
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Review optional verification requests. Documents stay private to authorized admins.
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
          Apply <code>0014_all_india_network.sql</code> to enable student verification review.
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

      <div className="liquid-card space-y-3 p-5">
        {loading ? (
          <div className="space-y-3">
            <div className="liquid-skeleton h-16 rounded-xl" />
            <div className="liquid-skeleton h-16 rounded-xl" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">
            <BadgeCheck className="mx-auto mb-2 h-6 w-6 text-[var(--accent)]" />
            No verification requests submitted yet.
          </div>
        ) : (
          rows.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-xs"
            >
              <div className="space-y-1">
                <p className="font-semibold text-[var(--text-primary)]">
                  {r.profiles?.full_name || r.user_id}{' '}
                  {r.profiles?.username ? `(@${r.profiles.username})` : ''}
                </p>
                <p className="text-[var(--text-secondary)]">
                  {r.colleges?.short_name || 'Campus'} ·{' '}
                  {r.method === 'institutional_email'
                    ? r.institutional_email
                    : r.document_name || 'Uploaded document'}{' '}
                  · Status: {r.status}
                </p>
                {r.notes && <p className="text-[var(--text-muted)]">{r.notes}</p>}
                {r.document_name && (
                  <a
                    href={`/api/profile/verification/document?id=${encodeURIComponent(r.id)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block font-semibold text-[var(--accent)] hover:underline"
                  >
                    Open private document
                  </a>
                )}
              </div>
              {r.status === 'pending' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setModalError(null);
                      setReviewNote('');
                      setPendingAction({ row: r, status: 'approved' });
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setModalError(null);
                      setReviewNote('');
                      setPendingAction({ row: r, status: 'rejected' });
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-red-500/40 px-3 py-1.5 font-semibold text-red-600 transition-colors hover:bg-red-500/10 disabled:opacity-60 dark:text-red-300"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <AdminConfirmModal
        open={Boolean(pendingAction)}
        title={
          pendingAction?.status === 'approved'
            ? 'Approve Student Verification?'
            : 'Reject Verification Request?'
        }
        description={
          pendingAction
            ? `${pendingAction.status === 'approved' ? 'Grant verified badge to' : 'Decline verification request for'} ${pendingAction.row.profiles?.full_name || pendingAction.row.user_id}.`
            : ''
        }
        confirmLabel={pendingAction?.status === 'approved' ? 'Approve Badge' : 'Reject Request'}
        destructive={pendingAction?.status === 'rejected'}
        busy={busy}
        reasonRequired={pendingAction?.status === 'rejected'}
        reasonValue={reviewNote}
        onReasonChange={setReviewNote}
        errorMessage={modalError}
        onCancel={() => !busy && setPendingAction(null)}
        onConfirm={() => void executeReview()}
      />
    </div>
  );
}
