'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Loader2,
  Paperclip,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  BUG_ATTACHMENT_MAX_BYTES,
  BUG_REPORT_CATEGORIES,
  BUG_REPORT_SEVERITIES,
} from '@/lib/validations/bug-report';
import type { BugReportCategory, BugReportSeverity } from '@/types/admin';
import { cn } from '@/lib/utils';

interface BugReportFormProps {
  mode?: 'modal' | 'page';
  initialUser?: {
    name?: string | null;
    email?: string | null;
  } | null;
  onClose?: () => void;
}

function collectSafeBrowserInfo(): string {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return '';
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    'Browser';
  const viewport = `${window.innerWidth}x${window.innerHeight}`;
  const uaSummary = navigator.userAgent.replace(/\s+/g, ' ').slice(0, 140);
  return `${platform} · Viewport ${viewport} · ${uaSummary}`;
}

function formatBytesSimple(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function BugReportForm({ mode = 'page', initialUser, onClose }: BugReportFormProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BugReportCategory>('ui_layout');
  const [severity, setSeverity] = useState<BugReportSeverity>('medium');
  const [description, setDescription] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [expectedBehavior, setExpectedBehavior] = useState('');
  const [actualBehavior, setActualBehavior] = useState('');
  const [pageUrl, setPageUrl] = useState('');
  const [reporterName, setReporterName] = useState(initialUser?.name ?? '');
  const [reporterEmail, setReporterEmail] = useState(initialUser?.email ?? '');
  const [browserInfo, setBrowserInfo] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    reportCode: string;
    emailStatus: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    let rafId: number | null = null;
    if (typeof window !== 'undefined') {
      rafId = window.requestAnimationFrame(() => {
        setPageUrl(window.location.href.slice(0, 480));
        setBrowserInfo(collectSafeBrowserInfo());
      });
    }

    if (!initialUser) {
      fetch('/api/auth/me', { cache: 'no-store' })
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as {
            isAuthenticated?: boolean;
            user?: { fullName?: string; email?: string };
          };
          if (json.isAuthenticated && json.user) {
            if (json.user.fullName) setReporterName((prev) => prev || json.user?.fullName || '');
            if (json.user.email) setReporterEmail((prev) => prev || json.user?.email || '');
          }
        })
        .catch(() => {
          // Guest user reporting cleanly without prefill
        });
    }

    return () => {
      if (rafId !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [initialUser]);

  const handleAttachmentChange = (file: File | undefined) => {
    setAttachmentError(null);
    if (!file) {
      setAttachment(null);
      return;
    }
    if (file.size === 0 || file.size > BUG_ATTACHMENT_MAX_BYTES) {
      setAttachmentError('Attachment must be non-empty and under 10 MB.');
      return;
    }
    const lower = file.name.toLowerCase();
    const validExt = ['.png', '.jpg', '.jpeg', '.webp', '.pdf', '.txt', '.log', '.mp4', '.webm'].some(
      (ext) => lower.endsWith(ext),
    );
    if (!validExt) {
      setAttachmentError('Accepted formats: PNG, JPG, WEBP, PDF, TXT/LOG, MP4, WEBM.');
      return;
    }
    setAttachment(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setAttachmentError(null);

    if (title.trim().length < 4) {
      setErrorMsg('Please enter a short descriptive report title (at least 4 characters).');
      return;
    }
    if (description.trim().length < 12) {
      setErrorMsg('Please provide a clear description (at least 12 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('category', category);
      formData.append('severity', severity);
      formData.append('description', description.trim());
      formData.append('stepsToReproduce', stepsToReproduce.trim());
      formData.append('expectedBehavior', expectedBehavior.trim());
      formData.append('actualBehavior', actualBehavior.trim());
      formData.append(
        'pageUrl',
        (pageUrl.trim() || (typeof window !== 'undefined' ? window.location.href.slice(0, 480) : '')).trim(),
      );
      formData.append('reporterName', reporterName.trim());
      formData.append('reporterEmail', reporterEmail.trim());
      formData.append(
        'browserInfo',
        (browserInfo.trim() || collectSafeBrowserInfo()).trim(),
      );
      if (attachment) {
        formData.append('attachment', attachment);
      }

      const res = await fetch('/api/bug-reports', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json()) as {
        success?: boolean;
        reportCode?: string;
        emailStatus?: string;
        message?: string;
        error?: string;
      };

      if (!res.ok || !json.reportCode) {
        setErrorMsg(json.error || 'Could not submit bug report right now.');
        return;
      }

      setSubmittedResult({
        reportCode: json.reportCode,
        emailStatus: json.emailStatus || 'unconfigured',
        message: json.message || 'Bug report saved successfully.',
      });
    } catch {
      setErrorMsg('Network error submitting bug report. Please check your connection and retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setSubmittedResult(null);
    setTitle('');
    setDescription('');
    setStepsToReproduce('');
    setExpectedBehavior('');
    setActualBehavior('');
    setAttachment(null);
    setErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const selectedCategoryMeta = BUG_REPORT_CATEGORIES.find((c) => c.value === category);

  if (submittedResult) {
    return (
      <div className="space-y-5 p-2 sm:p-4">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] uppercase text-[var(--accent)]">
            Report ID: {submittedResult.reportCode}
          </p>
          <h3 className="mt-1.5 font-serif text-2xl font-medium text-[var(--text-primary)]">
            Bug Report Recorded
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            {submittedResult.message}
          </p>
          <p className="mt-3 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            {submittedResult.emailStatus === 'sent'
              ? 'An alert email was also dispatched to the platform administration inbox.'
              : submittedResult.emailStatus === 'skipped_disabled'
                ? 'Saved inside the Admin Control Center Bug Reports queue (email alerts are currently paused in Admin Settings).'
                : submittedResult.emailStatus === 'failed'
                  ? 'Saved inside the Admin Control Center Bug Reports queue (email dispatch encountered an upstream error and is logged for staff review).'
                  : 'Saved inside the Admin Control Center Bug Reports queue. Instant outbound email dispatch activates once RESEND_API_KEY is configured in server environment variables.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex h-10 items-center rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)]"
          >
            Submit Another Report
          </button>
          {mode === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-5 text-xs font-semibold uppercase text-[var(--text-primary)]"
            >
              Close
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="flex items-start justify-between gap-4 border-b border-[var(--glass-stroke)] pb-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
            <Bug className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--accent)]">
              BTech Corner Technical Support
            </p>
            <h2 className="mt-1 font-serif text-2xl font-medium text-[var(--text-primary)]">
              Report a Bug or Issue
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Directly logged into the Admin Bug Reports inbox with full page diagnostics.
            </p>
          </div>
        </div>

        {mode === 'modal' && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bug report dialog"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="bug-title" className="block text-xs font-medium text-[var(--text-primary)]">
            Report Title *
          </label>
          <input
            id="bug-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Resource preview iframe blank on Semester 5 Notes"
            className="liquid-input mt-1.5 h-10 w-full px-3.5 text-sm"
          />
        </div>

        <div>
          <label htmlFor="bug-category" className="block text-xs font-medium text-[var(--text-primary)]">
            Bug Category *
          </label>
          <select
            id="bug-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as BugReportCategory)}
            className="liquid-input mt-1.5 h-10 w-full px-3 text-sm"
          >
            {BUG_REPORT_CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>
          {selectedCategoryMeta && (
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">{selectedCategoryMeta.hint}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--text-primary)]">
            Severity Level *
          </label>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label="Bug severity">
            {BUG_REPORT_SEVERITIES.map((sev) => (
              <button
                key={sev.value}
                type="button"
                role="radio"
                aria-checked={severity === sev.value}
                title={sev.description}
                onClick={() => setSeverity(sev.value)}
                className={cn(
                  'h-10 rounded-xl border px-2 font-mono text-[10px] font-semibold uppercase transition-all',
                  severity === sev.value
                    ? sev.value === 'critical'
                      ? 'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300'
                      : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-border)]',
                )}
              >
                {sev.label}
              </button>
            ))}
          </div>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="bug-desc" className="block text-xs font-medium text-[var(--text-primary)]">
            Detailed Description *
          </label>
          <textarea
            id="bug-desc"
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what happened, where it occurred, and any error message displayed..."
            className="liquid-input mt-1.5 w-full p-3 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="bug-steps" className="block text-xs font-medium text-[var(--text-primary)]">
            Steps to Reproduce (Optional)
          </label>
          <textarea
            id="bug-steps"
            rows={2}
            value={stepsToReproduce}
            onChange={(e) => setStepsToReproduce(e.target.value)}
            placeholder="1. Open /resources ... 2. Click Filter ... 3. Observe ..."
            className="liquid-input mt-1.5 w-full p-3 text-xs"
          />
        </div>

        <div>
          <label htmlFor="bug-expected" className="block text-xs font-medium text-[var(--text-primary)]">
            Expected Behavior (Optional)
          </label>
          <input
            id="bug-expected"
            type="text"
            value={expectedBehavior}
            onChange={(e) => setExpectedBehavior(e.target.value)}
            placeholder="What should have happened?"
            className="liquid-input mt-1.5 h-10 w-full px-3 text-xs"
          />
        </div>

        <div>
          <label htmlFor="bug-actual" className="block text-xs font-medium text-[var(--text-primary)]">
            Actual Behavior (Optional)
          </label>
          <input
            id="bug-actual"
            type="text"
            value={actualBehavior}
            onChange={(e) => setActualBehavior(e.target.value)}
            placeholder="What actually happened instead?"
            className="liquid-input mt-1.5 h-10 w-full px-3 text-xs"
          />
        </div>

        <div>
          <label htmlFor="bug-name" className="block text-xs font-medium text-[var(--text-primary)]">
            Your Name (Optional)
          </label>
          <input
            id="bug-name"
            type="text"
            value={reporterName}
            onChange={(e) => setReporterName(e.target.value)}
            placeholder="Student or guest name"
            className="liquid-input mt-1.5 h-10 w-full px-3 text-xs"
          />
        </div>

        <div>
          <label htmlFor="bug-email" className="block text-xs font-medium text-[var(--text-primary)]">
            Contact Email (Optional, for updates)
          </label>
          <input
            id="bug-email"
            type="email"
            value={reporterEmail}
            onChange={(e) => setReporterEmail(e.target.value)}
            placeholder="you@example.com"
            className="liquid-input mt-1.5 h-10 w-full px-3 text-xs"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="bug-url" className="block text-xs font-medium text-[var(--text-primary)]">
            Affected Page URL
          </label>
          <input
            id="bug-url"
            type="text"
            value={pageUrl}
            onChange={(e) => setPageUrl(e.target.value)}
            placeholder="https://.../resources"
            className="liquid-input mt-1.5 h-10 w-full px-3 font-mono text-[11px]"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-[var(--text-primary)]">
            Screenshot or Log Attachment (Optional — PNG, JPG, WEBP, PDF, TXT, MP4, WEBM · max 10 MB)
          </label>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              <Paperclip className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>{attachment ? 'Replace Attachment' : 'Attach Screenshot / File'}</span>
            </button>

            {attachment && (
              <div className="flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs text-[var(--text-primary)]">
                <span className="max-w-[220px] truncate font-mono text-[11px]">
                  {attachment.name} ({formatBytesSimple(attachment.size)})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAttachment(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Remove attachment"
                  className="text-red-500 hover:opacity-80"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.log,.mp4,.webm"
              className="sr-only"
              onChange={(e) => handleAttachmentChange(e.target.files?.[0])}
            />
          </div>
          {attachmentError && (
            <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{attachmentError}</p>
          )}
        </div>
      </div>

      {browserInfo && (
        <p className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-2 font-mono text-[10px] text-[var(--text-muted)]">
          Auto-captured client metadata: {browserInfo}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--glass-stroke)] pt-4">
        {mode === 'modal' && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-medium text-[var(--text-primary)]"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-6 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all hover:-translate-y-0.5 disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{submitting ? 'Submitting...' : 'Submit Bug Report'}</span>
        </button>
      </div>
    </form>
  );
}
