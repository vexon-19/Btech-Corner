'use client';

import React, { useEffect, useState } from 'react';
import { BadgeCheck, Clock, FileUp, Lock, Mail, ShieldCheck, XCircle } from 'lucide-react';
import type { AuthenticatedContext } from '@/types/auth';
import { cn } from '@/lib/utils';

interface VerificationItem {
  id: string;
  method: 'institutional_email' | 'document';
  institutionalEmail: string | null;
  documentName: string | null;
  hasDocument: boolean;
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export function VerificationRequestPanel({ context }: { context: AuthenticatedContext }) {
  const [method, setMethod] = useState<'institutional_email' | 'document'>('institutional_email');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [isVerified, setIsVerified] = useState(Boolean(context.profile.isVerified));
  const [requests, setRequests] = useState<VerificationItem[]>([]);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/profile/verification', { cache: 'no-store' });
      const json = (await res.json()) as {
        isVerified?: boolean;
        requests?: VerificationItem[];
        schemaMissing?: boolean;
      };
      if (res.ok) {
        setIsVerified(Boolean(json.isVerified));
        setRequests(json.requests ?? []);
        setSchemaMissing(Boolean(json.schemaMissing));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/profile/verification', { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json()) as {
          isVerified?: boolean;
          requests?: VerificationItem[];
          schemaMissing?: boolean;
        };
        if (!active || !res.ok) return;
        setIsVerified(Boolean(json.isVerified));
        setRequests(json.requests ?? []);
        setSchemaMissing(Boolean(json.schemaMissing));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      let res: Response;
      if (method === 'document') {
        const fd = new FormData();
        fd.set('method', 'document');
        fd.set('notes', notes);
        if (file) fd.set('document', file);
        res = await fetch('/api/profile/verification', { method: 'POST', body: fd });
      } else {
        res = await fetch('/api/profile/verification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ method: 'institutional_email', institutionalEmail: email, notes }),
        });
      }
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setFeedback({ kind: 'err', text: json.error || 'Could not submit request.' });
        return;
      }
      setFeedback({
        kind: 'ok',
        text: json.message || 'Verification request submitted successfully.',
      });
      setEmail('');
      setNotes('');
      setFile(null);
      await loadStatus();
    } catch {
      setFeedback({ kind: 'err', text: 'Network error submitting request.' });
    } finally {
      setSubmitting(false);
    }
  };

  const hasPending = requests.some((r) => r.status === 'pending');

  return (
    <div className="space-y-6">
      <div className="liquid-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--accent)]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Optional Student Verification
            </span>
            <h1 className="mt-3 font-serif text-3xl font-medium text-[var(--text-primary)]">
              Verify Your Campus Identity
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
              Verification is completely optional. Unverified students can still publish posts,
              join teams, and use all features. Verified students earn a public verification badge
              beside their name.
            </p>
          </div>
          {isVerified && (
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <BadgeCheck className="h-4 w-4" aria-hidden="true" />
              Verified Student
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-xs text-[var(--text-secondary)]">
          <Lock className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <span>
            Uploaded ID cards / supporting documents are stored in a private bucket accessible only
            to you and authorized administrators—never exposed publicly.
          </span>
        </div>
      </div>

      {schemaMissing && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-300">
          Verification storage requires SQL migration <code>0014_all_india_network.sql</code> to be
          applied in Supabase SQL Editor.
        </div>
      )}

      {!isVerified && !hasPending && !schemaMissing && (
        <form onSubmit={(e) => void handleSubmit(e)} className="liquid-card space-y-5 p-6">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMethod('institutional_email')}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition',
                method === 'institutional_email'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
              )}
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Institutional Email
            </button>
            <button
              type="button"
              onClick={() => setMethod('document')}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition',
                method === 'document'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
              )}
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              Upload College ID / Document
            </button>
          </div>

          {feedback && (
            <div
              className={cn(
                'rounded-xl border px-4 py-3 text-xs',
                feedback.kind === 'ok'
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300',
              )}
            >
              {feedback.text}
            </div>
          )}

          {method === 'institutional_email' ? (
            <div>
              <label htmlFor="inst-email" className="block text-xs font-semibold text-[var(--text-primary)]">
                Official College Email
              </label>
              <input
                id="inst-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@college.ac.in or name@university.edu"
                className="liquid-input mt-1.5 h-11 w-full px-3.5 text-sm"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="verify-doc" className="block text-xs font-semibold text-[var(--text-primary)]">
                Student ID Card / Admission Letter (Private · PDF/PNG/JPG/WebP, max 10 MB)
              </label>
              <input
                id="verify-doc"
                type="file"
                required
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1.5 block w-full text-xs text-[var(--text-secondary)] file:mr-3 file:rounded-full file:border file:border-[var(--glass-stroke)] file:bg-[var(--glass-surface)] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[var(--text-primary)]"
              />
            </div>
          )}

          <div>
            <label htmlFor="verify-notes" className="block text-xs font-semibold text-[var(--text-primary)]">
              Additional Notes (Optional)
            </label>
            <textarea
              id="verify-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. B.Tech CSE 2024–28 batch"
              className="liquid-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || (method === 'document' && !file)}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-6 text-xs font-semibold text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Verification Request'}
          </button>
        </form>
      )}

      {/* Request History */}
      <div className="liquid-card p-6">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Verification History</h2>
        {loading ? (
          <p className="mt-3 text-xs text-[var(--text-muted)]">Loading verification status...</p>
        ) : requests.length === 0 ? (
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            No verification requests submitted yet.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {requests.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-xs"
              >
                <div className="space-y-1">
                  <p className="font-semibold text-[var(--text-primary)]">
                    {r.method === 'institutional_email'
                      ? `Institutional Email: ${r.institutionalEmail}`
                      : `Document: ${r.documentName || 'Uploaded ID'}`}
                  </p>
                  {r.notes && <p className="text-[var(--text-secondary)]">{r.notes}</p>}
                  {r.reviewNote && (
                    <p className="text-[var(--text-muted)]">Admin note: {r.reviewNote}</p>
                  )}
                  {r.hasDocument && (
                    <a
                      href={`/api/profile/verification/document?id=${encodeURIComponent(r.id)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block font-semibold text-[var(--accent)] hover:underline"
                    >
                      View my uploaded document
                    </a>
                  )}
                </div>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold uppercase',
                    r.status === 'approved' && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                    r.status === 'pending' && 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                    r.status === 'rejected' && 'bg-red-500/15 text-red-700 dark:text-red-300',
                  )}
                >
                  {r.status === 'approved' && <BadgeCheck className="h-3.5 w-3.5" />}
                  {r.status === 'pending' && <Clock className="h-3.5 w-3.5" />}
                  {r.status === 'rejected' && <XCircle className="h-3.5 w-3.5" />}
                  {r.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
