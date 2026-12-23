'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

interface PwaInstallContextValue {
  isStandalone: boolean;
  isIOSSafari: boolean;
  canInstallNative: boolean;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  openIosGuide: () => void;
}

const DISMISS_STORAGE_KEY = 'btech_corner_pwa_banner_dismissed_at';
const DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

const PwaInstallContext = createContext<PwaInstallContextValue>({
  isStandalone: false,
  isIOSSafari: false,
  canInstallNative: false,
  triggerInstall: async () => 'unavailable',
  openIosGuide: () => undefined,
});

export function usePwaInstall() {
  return useContext(PwaInstallContext);
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    nav.standalone === true
  );
}

function detectIOSSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const nav = window.navigator as Navigator & { maxTouchPoints?: number };
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1);
  if (!isIOS) return false;
  const isThirdPartyBrowser = /CriOS|FxiOS|OPiOS|EdgiOS|DuckDuckGo/.test(ua);
  const isSafari = /Safari/.test(ua);
  return isSafari && !isThirdPartyBrowser;
}

function isBannerDismissedRecently(): boolean {
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function subscribeDisplayMode(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const media = window.matchMedia('(display-mode: standalone)');
  const fullMedia = window.matchMedia('(display-mode: fullscreen)');
  media.addEventListener?.('change', callback);
  fullMedia.addEventListener?.('change', callback);
  return () => {
    media.removeEventListener?.('change', callback);
    fullMedia.removeEventListener?.('change', callback);
  };
}

function subscribeStaticClient(): () => void {
  return () => undefined;
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedViaEvent, setInstalledViaEvent] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [bannerEligible, setBannerEligible] = useState(false);
  const [bannerTimerElapsed, setBannerTimerElapsed] = useState(false);

  const detectedStandalone = useSyncExternalStore(
    subscribeDisplayMode,
    detectStandalone,
    () => false,
  );
  const detectedIosSafari = useSyncExternalStore(
    subscribeStaticClient,
    detectIOSSafari,
    () => false,
  );
  const isStandalone = detectedStandalone || installedViaEvent;
  const isIOSSafari = !isStandalone && detectedIosSafari;

  // Register privacy-safe service worker strictly in production over HTTPS or localhost
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') return;

    const isSecure =
      window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';
    if (!isSecure) return;

    let registrationRef: ServiceWorkerRegistration | null = null;

    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          registrationRef = reg;
          // Trigger update check when user returns to the app tab/window
          const onVisibility = () => {
            if (document.visibilityState === 'visible') {
              registrationRef?.update().catch(() => undefined);
            }
          };
          document.addEventListener('visibilitychange', onVisibility);
          return () => document.removeEventListener('visibilitychange', onVisibility);
        })
        .catch(() => {
          // Silently ignore SW registration errors on restricted WebViews
        });
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
  }, []);

  // Track beforeinstallprompt and appinstalled events
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      if (!detectStandalone() && !isBannerDismissedRecently()) {
        setBannerEligible(true);
      }
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalledViaEvent(true);
      setBannerEligible(false);
      setBannerTimerElapsed(false);
      setIosGuideOpen(false);
      try {
        window.localStorage.removeItem(DISMISS_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  // Delay non-intrusive mobile install banner slightly so initial page load stays clean
  useEffect(() => {
    if (!bannerEligible || isStandalone || !deferredPrompt) return;
    const timer = window.setTimeout(() => setBannerTimerElapsed(true), 3500);
    return () => window.clearTimeout(timer);
  }, [bannerEligible, deferredPrompt, isStandalone]);

  const dismissBanner = useCallback(() => {
    setBannerTimerElapsed(false);
    setBannerEligible(false);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  }, []);

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt) return 'unavailable' as const;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      setBannerTimerElapsed(false);
      setBannerEligible(false);
      if (choice.outcome === 'dismissed') {
        try {
          window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
        } catch {
          // ignore
        }
      }
      return choice.outcome;
    } catch {
      return 'unavailable' as const;
    }
  }, [deferredPrompt]);

  const bannerVisible = bannerTimerElapsed && bannerEligible && !isStandalone && Boolean(deferredPrompt);

  const openIosGuide = useCallback(() => {
    setIosGuideOpen(true);
  }, []);

  const hideBannerOnRoute =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/onboarding') ||
    pathname === '/ai-assistant';

  return (
    <PwaInstallContext.Provider
      value={{
        isStandalone,
        isIOSSafari,
        canInstallNative: Boolean(deferredPrompt) && !isStandalone,
        triggerInstall,
        openIosGuide,
      }}
    >
      {children}

      {/* One-time compact mobile install prompt (Android/Chromium only; clear of SHREE AI launcher & bottom nav) */}
      {bannerVisible && deferredPrompt && !isStandalone && !hideBannerOnRoute && (
        <div
          role="region"
          aria-label="Install BTech Corner App"
          className="fixed right-[4.75rem] bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 z-40 sm:right-auto sm:bottom-5 sm:left-5 sm:w-80 xl:hidden"
        >
          <div className="liquid-panel-strong flex items-center gap-2.5 rounded-2xl border-[var(--accent-border)] p-2.5 shadow-lg">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--glass-stroke)] bg-white p-1">
              <Image
                src="/images/btech-corner-mark.png"
                alt="BTech Corner"
                width={28}
                height={28}
                className="h-7 w-7 object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                Install BTech Corner
              </p>
              <p className="truncate text-[10px] text-[var(--text-secondary)]">
                Fast app-like access on your phone
              </p>
            </div>
            <button
              type="button"
              onClick={() => void triggerInstall()}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-foreground)] transition-opacity hover:opacity-90"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              Install
            </button>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Dismiss install suggestion"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* iOS Safari Add to Home Screen Guide (never shows a fake native install button) */}
      {iosGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add BTech Corner to Home Screen"
          className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/45 p-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center"
        >
          <div className="liquid-panel-strong w-full max-w-sm space-y-4 rounded-3xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--glass-stroke)] bg-white p-1.5">
                  <Image
                    src="/images/btech-corner-mark.png"
                    alt="BTech Corner"
                    width={32}
                    height={32}
                    className="h-8 w-8 object-contain"
                  />
                </div>
                <div>
                  <h2 className="font-serif text-lg font-medium text-[var(--text-primary)]">
                    Add to Home Screen
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Install BTech Corner on iPhone or iPad
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                aria-label="Close instructions"
                className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--glass-surface-subtle)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs text-[var(--text-secondary)]">
              <li className="flex items-center gap-2.5 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Share className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>
                  1. Tap the <strong className="text-[var(--text-primary)]">Share</strong> button in
                  Safari&apos;s toolbar.
                </span>
              </li>
              <li className="flex items-center gap-2.5 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                  <PlusSquare className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>
                  2. Scroll down and tap{' '}
                  <strong className="text-[var(--text-primary)]">Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-center gap-2.5 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  3
                </span>
                <span>
                  3. Tap <strong className="text-[var(--text-primary)]">Add</strong> in the top-right
                  corner to launch BTech Corner like an app.
                </span>
              </li>
            </ol>

            <LiquidButton
              type="button"
              variant="primary"
              size="md"
              onClick={() => setIosGuideOpen(false)}
              className="w-full rounded-full"
            >
              Got it
            </LiquidButton>
          </div>
        </div>
      )}
    </PwaInstallContext.Provider>
  );
}
