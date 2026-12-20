'use client';

import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';

export function AdminConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm Action',
  destructive = false,
  busy = false,
  reasonRequired = false,
  reasonValue = '',
  onReasonChange,
  errorMessage = null,
  extraContent,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  reasonRequired?: boolean;
  reasonValue?: string;
  onReasonChange?: (val: string) => void;
  errorMessage?: string | null;
  extraContent?: React.ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            aria-hidden="true"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
            onClick={() => !busy && onCancel()}
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-confirm-title"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="liquid-panel-strong relative z-10 w-full max-w-md p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={
                    destructive
                      ? 'flex h-9 w-9 items-center justify-center rounded-xl border border-red-500/35 bg-red-500/12 text-red-600 dark:text-red-400'
                      : 'flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  }
                >
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3
                  id="admin-confirm-title"
                  className="font-serif text-xl font-medium text-[var(--text-primary)]"
                >
                  {title}
                </h3>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
                aria-label="Close confirmation dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--glass-stroke)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">{description}</p>

            {errorMessage && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/12 px-3 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}

            {onReasonChange && (
              <div className="mt-4">
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-primary)]">
                  Audit Reason {reasonRequired ? '*' : '(Optional)'}
                </label>
                <textarea
                  rows={3}
                  value={reasonValue}
                  onChange={(e) => onReasonChange(e.target.value)}
                  placeholder="Enter moderation reason recorded in immutable audit logs..."
                  className="liquid-input p-2.5 text-xs"
                />
              </div>
            )}

            {extraContent && <div className="mt-4">{extraContent}</div>}

            <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-[var(--glass-stroke)] pt-4">
              <LiquidButton
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={onCancel}
                className="rounded-full"
              >
                Cancel
              </LiquidButton>
              <LiquidButton
                variant={destructive ? 'destructive' : 'primary'}
                size="sm"
                loading={busy}
                disabled={busy || (reasonRequired && reasonValue.trim().length < 3)}
                onClick={onConfirm}
                className="rounded-full"
              >
                {confirmLabel}
              </LiquidButton>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
