'use client';

import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useThemePreferences } from '@/components/theme/ThemeProvider';
import type { AccentColor, ThemeMode } from '@/types';

/**
 * Non-blocking banner shown only when saved user_preferences failed to load
 * transiently. Lets the signed-in user retry once on demand without breaking
 * page rendering or triggering automatic retry loops.
 */
export function PreferencesStatusBanner() {
  const { applyAccountPreferences } = useThemePreferences();
  const [hidden, setHidden] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryNote, setRetryNote] = useState<string | null>(null);

  if (hidden) return null;

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    setRetryNote(null);
    try {
      const res = await fetch('/api/preferences', { cache: 'no-store' });
      if (!res.ok) {
        setRetryNote('Still unable to reach saved preferences. Showing defaults for now.');
        return;
      }
      const payload = (await res.json()) as {
        authenticated?: boolean;
        preferencesStatus?: 'loaded' | 'unavailable';
        preferences?: { mode: ThemeMode; accent: AccentColor };
      };
      if (
        payload.authenticated &&
        payload.preferencesStatus === 'loaded' &&
        payload.preferences
      ) {
        applyAccountPreferences(payload.preferences);
        setHidden(true);
        return;
      }
      setRetryNote('Saved preferences are still reconnecting. Defaults remain active.');
    } catch {
      setRetryNote('Network error while retrying preferences.');
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/8 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300"
    >
      <div className="space-y-0.5">
        <p className="font-medium">
          Using default display preferences while your saved settings reconnect.
        </p>
        {retryNote && <p className="text-[11px] opacity-85">{retryNote}</p>}
      </div>
      <button
        type="button"
        disabled={retrying}
        onClick={() => void handleRetry()}
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-amber-500/40 bg-[var(--glass-surface-strong)] px-3 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)] disabled:opacity-60"
      >
        <RefreshCw
          className={retrying ? 'h-3 w-3 animate-spin' : 'h-3 w-3'}
          aria-hidden="true"
        />
        <span>{retrying ? 'Retrying...' : 'Retry preferences'}</span>
      </button>
    </div>
  );
}
