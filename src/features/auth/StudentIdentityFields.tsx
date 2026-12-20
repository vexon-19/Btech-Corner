'use client';

import React, { useEffect, useState } from 'react';
import { AtSign, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { isValidStudentUsername, normalizeStudentUsername } from '@/lib/validations/auth';

export type UsernameAvailabilityStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'available'; normalized: string }
  | { state: 'unavailable'; reason: string };

export function useUsernameCheck(rawUsername: string, excludeUserId?: string) {
  const normalized = normalizeStudentUsername(rawUsername || '');
  const [asyncResult, setAsyncResult] = useState<{
    checkedFor: string;
    result: UsernameAvailabilityStatus;
  } | null>(null);

  useEffect(() => {
    if (!normalized || normalized.length < 3 || !isValidStudentUsername(normalized)) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const qs = new URLSearchParams({ username: normalized });
          if (excludeUserId) qs.set('excludeUserId', excludeUserId);
          const res = await fetch(`/api/auth/check-username?${qs.toString()}`, {
            cache: 'no-store',
          });
          const json = (await res.json()) as {
            available?: boolean;
            normalized?: string;
            reason?: string;
          };
          if (cancelled) return;
          setAsyncResult({
            checkedFor: normalized,
            result: json.available
              ? { state: 'available', normalized: json.normalized || normalized }
              : { state: 'unavailable', reason: json.reason || 'Already taken' },
          });
        } catch {
          // Ignore transient network errors while typing
        }
      })();
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [excludeUserId, normalized]);

  if (!normalized || normalized.length < 3) {
    return { state: 'idle' } as const;
  }
  if (!isValidStudentUsername(normalized)) {
    return {
      state: 'unavailable',
      reason: 'Use 3–30 lowercase letters, numbers, _ or - (not reserved).',
    } as const;
  }
  if (asyncResult && asyncResult.checkedFor === normalized) {
    return asyncResult.result;
  }
  return { state: 'checking' } as const;
}

export function UsernameStatusIndicator({ status }: { status: UsernameAvailabilityStatus }) {
  if (status.state === 'idle') return null;
  if (status.state === 'checking') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
        Checking...
      </span>
    );
  }
  if (status.state === 'available') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        @{status.normalized} available
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 dark:text-red-400">
      <XCircle className="h-3 w-3" aria-hidden="true" />
      {status.reason}
    </span>
  );
}

interface TagChipInputProps {
  id: string;
  label: string;
  placeholder: string;
  values: string[];
  onChange: (next: string[]) => void;
  suggestions?: readonly string[];
}

export function TagChipInput({
  id,
  label,
  placeholder,
  values,
  onChange,
  suggestions = [],
}: TagChipInputProps) {
  const [draft, setDraft] = useState('');

  const addTag = (raw: string) => {
    const clean = raw.trim().slice(0, 40);
    if (!clean || values.length >= 15) return;
    if (values.some((v) => v.toLowerCase() === clean.toLowerCase())) return;
    onChange([...values, clean]);
    setDraft('');
  };

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-[var(--text-primary)]">
        {label} <span className="font-mono text-[10px] text-[var(--text-muted)]">(Optional)</span>
      </label>
      <div className="liquid-input mt-1.5 flex min-h-11 flex-wrap items-center gap-1.5 px-3 py-2">
        {values.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)]"
          >
            {tag}
            <button
              type="button"
              onClick={() => onChange(values.filter((t) => t !== tag))}
              className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label={`Remove ${tag}`}
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              addTag(draft);
            }
          }}
          onBlur={() => {
            if (draft.trim()) addTag(draft);
          }}
          placeholder={values.length === 0 ? placeholder : 'Add another...'}
          className="min-w-[140px] flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
      </div>
      {suggestions.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {suggestions
            .filter((s) => !values.some((v) => v.toLowerCase() === s.toLowerCase()))
            .slice(0, 6)
            .map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => addTag(s)}
                className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 text-[10px] text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
              >
                + {s}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

export { AtSign };
