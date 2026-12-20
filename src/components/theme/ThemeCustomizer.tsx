'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Monitor, Moon, Palette, Sparkles, Sun, X } from 'lucide-react';
import { ACCENT_OPTIONS, THEME_MODES } from '@/config/theme';
import { useThemePreferences } from '@/components/theme/ThemeProvider';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { cn } from '@/lib/utils';

export function ThemeCustomizer() {
  const [open, setOpen] = useState(false);
  const { mode, accent, setMode, setAccent, resolvedTheme, animatedDarkBg, setAnimatedDarkBg } =
    useThemePreferences();
  const prefersReduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const ModeIcon = mode === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;

  return (
    <div ref={containerRef} className="relative">
      <LiquidButton
        variant="pill"
        size="sm"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Customize appearance theme and accent color"
        className="h-9 px-2.5 sm:px-3"
      >
        <ModeIcon className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
        <span className="hidden sm:inline">Theme</span>
        <span
          className="h-2.5 w-2.5 rounded-full border border-black/15"
          style={{ backgroundColor: 'var(--accent)' }}
          aria-hidden="true"
        />
      </LiquidButton>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Appearance settings"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.95 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="liquid-glass-strong fixed inset-x-3 top-[max(4.75rem,calc(env(safe-area-inset-top)+4.25rem))] z-50 max-h-[calc(100dvh-6rem)] origin-top overflow-y-auto rounded-2xl border-[var(--glass-stroke-accent)] p-4 shadow-[var(--glass-highlight),var(--glass-shadow-hover)] sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-80 sm:origin-top-right sm:p-5"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[var(--border-default)] pb-3">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
                  Appearance Settings
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close appearance settings"
                className="p-1 text-[var(--text-secondary)] transition-all hover:scale-110 hover:text-[var(--text-primary)] active:scale-95"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                  Surface Mode
                </p>
                <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Surface mode">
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
                          'flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-[11px] font-medium transition-all duration-150 active:scale-95',
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        <Icon
                          className={cn('h-3.5 w-3.5', active ? 'text-[var(--accent)]' : '')}
                          aria-hidden="true"
                        />
                        <span>{item.id === 'system' ? 'System' : item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                  Accent Signature
                </p>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Accent color">
                  {ACCENT_OPTIONS.map((item) => {
                    const active = accent === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setAccent(item.id)}
                        className={cn(
                          'flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium transition-all duration-150 active:scale-[0.97]',
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: item.swatchHex }}
                            aria-hidden="true"
                          />
                          <span>{item.label.split(' ').pop()}</span>
                        </span>
                        {active && <Check className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[var(--glass-stroke)] pt-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                      <span>Dark Wave Backdrop</span>
                    </p>
                    <p className="mt-0.5 text-[10px] leading-snug text-[var(--text-secondary)]">
                      {resolvedTheme === 'dark'
                        ? 'Flowing cobalt waves on OLED black'
                        : 'Pastel sky waves active (Light)'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={animatedDarkBg}
                    aria-label="Toggle animated liquid wave background for dark theme"
                    onClick={() => setAnimatedDarkBg(!animatedDarkBg)}
                    className={cn(
                      'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
                      animatedDarkBg
                        ? 'border-[var(--accent)] bg-[var(--accent)]'
                        : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)]',
                    )}
                  >
                    <span
                      className={cn(
                        'pointer-events-none inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform duration-200',
                        animatedDarkBg ? 'translate-x-5' : 'translate-x-0',
                      )}
                    />
                  </button>
                </div>
              </div>

              <p className="border-t border-[var(--border-default)] pt-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Saved automatically and synced with your student account across sessions.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
