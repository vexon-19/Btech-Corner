'use client';

import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { THEME_MODES } from '@/config/theme';
import { useThemePreferences } from '@/components/theme/ThemeProvider';
import { cn } from '@/lib/utils';

export function CompactThemeModeSwitch({ className }: { className?: string }) {
  const { mode, setMode } = useThemePreferences();

  return (
    <div
      role="radiogroup"
      aria-label="Theme mode"
      className={cn(
        'grid grid-cols-3 gap-1 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-1',
        className,
      )}
    >
      {THEME_MODES.map((item) => {
        const active = mode === item.id;
        const Icon = item.id === 'light' ? Sun : item.id === 'dark' ? Moon : Monitor;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setMode(item.id)}
            className={cn(
              'flex h-8 items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors',
              active
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{item.id === 'system' ? 'Auto' : item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
