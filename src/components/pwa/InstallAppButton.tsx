'use client';

import React from 'react';
import { Download } from 'lucide-react';
import { usePwaInstall } from '@/components/pwa/PwaProvider';
import { cn } from '@/lib/utils';

export function InstallAppButton({
  variant = 'footer',
  compactMobile = false,
  onAction,
  className,
}: {
  variant?: 'header' | 'footer' | 'drawer';
  compactMobile?: boolean;
  onAction?: () => void;
  className?: string;
}) {
  const {
    isStandalone,
    canShowInstallAction,
    actionTitle,
    actionDescription,
    handleInstallClick,
  } = usePwaInstall();

  // Hide completely when already installed or when the platform has no supported install route
  if (isStandalone || !canShowInstallAction) {
    return null;
  }

  const handleClick = () => {
    onAction?.();
    handleInstallClick();
  };

  if (variant === 'header') {
    return (
      <button
        type="button"
        onClick={handleClick}
        title={actionTitle}
        aria-label={actionTitle}
        className={cn(
          'inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)] transition-all duration-150 hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:h-9 sm:gap-1.5 sm:px-3',
          compactMobile ? 'w-8 px-0 sm:w-auto sm:px-3' : 'px-2.5',
          className,
        )}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className={compactMobile ? 'hidden sm:inline' : 'hidden min-[350px]:inline'}>
          Install
        </span>
      </button>
    );
  }

  if (variant === 'drawer') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          'flex w-full items-center gap-3 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-3 text-left transition-colors hover:opacity-95 active:scale-[0.99]',
          className,
        )}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)]">
          <Download className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {actionTitle}
          </p>
          <p className="truncate text-xs text-[var(--text-secondary)]">
            {actionDescription}
          </p>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      title={actionTitle}
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent)] transition-all hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)] active:scale-95',
        className,
      )}
    >
      <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Install</span>
    </button>
  );
}
