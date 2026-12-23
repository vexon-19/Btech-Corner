'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AUTH_SESSION_UPDATED_EVENT } from '@/lib/auth-events';
import { buildShreePageContext } from '@/lib/shree/page-context';
import { ShreeBrandLogo } from '@/components/shree/ShreeBrandLogo';
import { ShreeChatPanel } from '@/components/shree/ShreeChatPanel';
import { cn } from '@/lib/utils';
import type { ShreePublicConfig } from '@/types/shree';

const INITIAL_CLIENT_CONFIG: ShreePublicConfig = {
  enabled: true,
  welcomeMessage:
    "Hey! I'm SHREE ✨\nYour AI study companion at BTech Corner.\nHow can I help you today?",
  suggestedPrompts: [
    'Find my semester notes',
    'Explain a difficult topic',
    'Help me with programming',
    'Find previous year papers',
    'How do I upload resources?',
    'Help me use BTech Corner',
  ],
  aiConfigured: true,
  providerLabel: 'SHREE AI',
  isAuthenticated: false,
  userSummary: null,
};

export function ShreeFloatingWidget() {
  const pathname = usePathname();
  const pageContext = buildShreePageContext(pathname);
  const prefersReduced = useReducedMotion();
  const [config, setConfig] = useState<ShreePublicConfig>(INITIAL_CLIENT_CONFIG);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [hasOpenedOnce, setHasOpenedOnce] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  // Reposition launcher/drawer smoothly when mobile virtual keyboard opens
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const onResize = () => {
      const hiddenPx = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setKeyboardOffset(hiddenPx > 80 ? hiddenPx : 0);
    };
    onResize();
    vv.addEventListener('resize', onResize);
    vv.addEventListener('scroll', onResize);
    return () => {
      vv.removeEventListener('resize', onResize);
      vv.removeEventListener('scroll', onResize);
    };
  }, []);

  useEffect(() => {
    let active = true;

    const fetchConfig = () => {
      fetch('/api/shree/config', { cache: 'no-store' })
        .then(async (res) => {
          if (!active || !res.ok) return;
          const json = (await res.json()) as ShreePublicConfig;
          if (active) {
            setConfig(json);
            setConfigLoaded(true);
          }
        })
        .catch(() => {
          if (active) setConfigLoaded(true);
        });
    };

    fetchConfig();
    window.addEventListener(AUTH_SESSION_UPDATED_EVENT, fetchConfig);
    return () => {
      active = false;
      window.removeEventListener(AUTH_SESSION_UPDATED_EVENT, fetchConfig);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const openChat = () => {
    setHasOpenedOnce(true);
    setIsOpen(true);
  };

  if ((configLoaded && !config.enabled) || pathname === '/ai-assistant') {
    return null;
  }

  const launcherBottomStyle =
    keyboardOffset > 0 ? { bottom: `${keyboardOffset + 12}px` } : undefined;

  return (
    <>
      {/* Floating Compact SHREE AI Launcher — sits above mobile bottom nav, circular icon only on mobile */}
      <AnimatePresence>
        {!isOpen && (
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.88, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={launcherBottomStyle}
            className="fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 xl:right-6 xl:bottom-6"
          >
            <button
              type="button"
              onClick={openChat}
              title="Ask SHREE AI"
              aria-label="Ask SHREE AI"
              className={cn(
                'shree-matte-launcher group relative flex h-12 w-12 items-center justify-center rounded-full sm:h-14 sm:w-14 xl:h-[60px] xl:w-[60px]',
                'transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.03] active:scale-[0.96]',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none motion-reduce:hover:translate-y-0',
              )}
            >
              <ShreeBrandLogo iconOnly size="sm" className="shrink-0 xl:hidden" />
              <ShreeBrandLogo iconOnly size="md" className="hidden shrink-0 xl:flex" />

              <span
                className={cn(
                  'absolute top-0 right-0 h-3 w-3 rounded-full border-2 border-[var(--shree-window-fallback)] shadow-xs sm:top-0.5 sm:right-0.5 sm:h-3.5 sm:w-3.5',
                  config.aiConfigured ? 'bg-emerald-500' : 'bg-amber-500',
                )}
                aria-hidden="true"
              />

              {/* Hover/Focus Label Pill — desktop only (hidden on mobile by default) */}
              <span
                role="tooltip"
                className={cn(
                  'shree-matte-launcher pointer-events-none absolute top-1/2 right-full z-10 mr-3 hidden -translate-y-1/2 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] opacity-0 transition-opacity duration-150',
                  'xl:inline-flex xl:group-hover:opacity-100 xl:group-focus-visible:opacity-100',
                  'motion-reduce:transition-none',
                )}
              >
                Ask SHREE <span className="ml-1 text-[var(--accent)]">AI</span>
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lazy Chat Drawer Window (preserves conversation when minimized) */}
      {hasOpenedOnce && (
        <motion.div
          role="dialog"
          aria-modal="false"
          aria-label="SHREE AI Study Companion"
          initial={prefersReduced ? false : { opacity: 0, y: 18, scale: 0.96 }}
          animate={
            isOpen
              ? { opacity: 1, y: 0, scale: 1 }
              : { opacity: 0, y: 16, scale: 0.96 }
          }
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          style={
            keyboardOffset > 0
              ? { bottom: `${keyboardOffset + 8}px`, top: 'max(0.5rem, env(safe-area-inset-top))' }
              : undefined
          }
          className={cn(
            'fixed z-[60] flex min-h-0 flex-col origin-bottom-right',
            !isOpen && 'pointer-events-none invisible',
            isMaximized
              ? 'inset-x-2 top-[max(0.5rem,env(safe-area-inset-top))] bottom-[max(0.5rem,env(safe-area-inset-bottom))] sm:inset-auto sm:right-5 sm:bottom-5 sm:h-[min(760px,calc(100dvh-2.5rem))] sm:w-[min(780px,calc(100vw-2.5rem))] lg:right-6 lg:bottom-6'
              : 'inset-x-2 top-[max(0.5rem,env(safe-area-inset-top))] bottom-[max(0.5rem,env(safe-area-inset-bottom))] sm:inset-auto sm:right-5 sm:bottom-5 sm:h-[min(620px,calc(100dvh-2.5rem))] sm:w-[min(420px,calc(100vw-2.5rem))] lg:right-6 lg:bottom-6',
          )}
        >
          <ShreeChatPanel
            config={config}
            mode="widget"
            pageContext={pageContext}
            isMaximized={isMaximized}
            onToggleMaximize={() => setIsMaximized((v) => !v)}
            onMinimize={() => setIsOpen(false)}
            onClose={() => {
              setIsOpen(false);
              setIsMaximized(false);
            }}
            className="min-h-0 flex-1"
          />
        </motion.div>
      )}
    </>
  );
}
