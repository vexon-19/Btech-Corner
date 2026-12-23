'use client';

import React from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePwaInstall } from '@/components/pwa/PwaProvider';

export function InstallAppButton({
  variant = 'footer',
  onAction,
}: {
  variant?: 'footer' | 'drawer';
  onAction?: () => void;
}) {
  const { isStandalone, isIOSSafari, canInstallNative, triggerInstall, openIosGuide } =
    usePwaInstall();

  // Show ONLY when installable (native prompt ready or iOS Safari) and NOT already installed
  if (isStandalone || (!canInstallNative && !isIOSSafari)) {
    return null;
  }

  const handleClick = () => {
    onAction?.();
    if (canInstallNative) {
      void triggerInstall();
    } else if (isIOSSafari) {
      openIosGuide();
    }
  };

  if (variant === 'drawer') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="flex w-full items-center gap-3 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-3 text-left transition-colors hover:opacity-95 active:scale-[0.99]"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)]">
          {canInstallNative ? (
            <Download className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Smartphone className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {canInstallNative ? 'Install BTech Corner' : 'Add to Home Screen'}
          </p>
          <p className="truncate text-[11px] text-[var(--text-secondary)]">
            {canInstallNative
              ? 'Get the standalone mobile app experience'
              : 'View iPhone & iPad Safari install steps'}
          </p>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-[11px] font-semibold text-[var(--accent)] transition-opacity hover:opacity-90"
    >
      {canInstallNative ? (
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{canInstallNative ? 'Install App' : 'Add to Home Screen'}</span>
    </button>
  );
}
