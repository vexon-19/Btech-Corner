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
import {
  CheckCircle2,
  Download,
  Laptop,
  Menu,
  MonitorDown,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export type InstallOs = 'android' | 'ios' | 'windows' | 'mac' | 'other';
export type InstallBrowser = 'chrome' | 'edge' | 'safari' | 'firefox' | 'other';

export interface InstallPlatformInfo {
  os: InstallOs;
  browser: InstallBrowser;
  supportsManualGuide: boolean;
  label: string;
}

interface PwaInstallContextValue {
  isStandalone: boolean;
  platform: InstallPlatformInfo;
  canInstallNative: boolean;
  canShowInstallAction: boolean;
  actionTitle: string;
  actionDescription: string;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  handleInstallClick: () => void;
}

const DEFAULT_PLATFORM: InstallPlatformInfo = {
  os: 'other',
  browser: 'other',
  supportsManualGuide: false,
  label: 'Install BTech Corner',
};

const PwaInstallContext = createContext<PwaInstallContextValue>({
  isStandalone: false,
  platform: DEFAULT_PLATFORM,
  canInstallNative: false,
  canShowInstallAction: false,
  actionTitle: 'Install BTech Corner',
  actionDescription: 'Install as an app for quick access',
  triggerInstall: async () => 'unavailable',
  handleInstallClick: () => undefined,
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
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    nav.standalone === true
  );
}

function detectInstallPlatform(): InstallPlatformInfo {
  if (typeof window === 'undefined') return DEFAULT_PLATFORM;

  const ua = window.navigator.userAgent;
  const nav = window.navigator as Navigator & { maxTouchPoints?: number };
  const platformStr = window.navigator.platform || '';

  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (platformStr === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1);
  const isAndroid = /Android/i.test(ua);
  const isWindows = /Win/i.test(platformStr) || /Windows NT/i.test(ua);
  const isMac = !isIOS && (/Mac/i.test(platformStr) || /Macintosh/i.test(ua));

  const isEdge = /EdgA|EdgiOS|Edg\//.test(ua);
  const isFirefox = /Firefox|FxiOS/.test(ua);
  const isOpera = /OPR\/|OPiOS/.test(ua);
  const isSamsung = /SamsungBrowser/i.test(ua);
  const isChrome = /Chrome|CriOS/.test(ua) && !isEdge && !isOpera && !isSamsung;
  const isSafari = /Safari/.test(ua) && !/Chrome|CriOS|FxiOS|OPiOS|EdgiOS|Edg\/|DuckDuckGo/.test(ua);

  const os: InstallOs = isIOS
    ? 'ios'
    : isAndroid
      ? 'android'
      : isWindows
        ? 'windows'
        : isMac
          ? 'mac'
          : 'other';

  const browser: InstallBrowser = isEdge
    ? 'edge'
    : isChrome || isSamsung
      ? 'chrome'
      : isSafari
        ? 'safari'
        : isFirefox
          ? 'firefox'
          : 'other';

  if (os === 'ios' && browser === 'safari') {
    return {
      os,
      browser,
      supportsManualGuide: true,
      label: 'Add to Home Screen',
    };
  }

  if (os === 'windows' && (browser === 'chrome' || browser === 'edge')) {
    return {
      os,
      browser,
      supportsManualGuide: true,
      label: 'Install on Windows',
    };
  }

  if (os === 'mac' && (browser === 'safari' || browser === 'chrome' || browser === 'edge')) {
    return {
      os,
      browser,
      supportsManualGuide: true,
      label: 'Install on Mac',
    };
  }

  if (os === 'android' && (browser === 'chrome' || browser === 'edge')) {
    return {
      os,
      browser,
      supportsManualGuide: true,
      label: 'Install App',
    };
  }

  return {
    os,
    browser,
    supportsManualGuide: false,
    label: 'Install BTech Corner',
  };
}

function subscribeDisplayMode(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const queries = [
    window.matchMedia('(display-mode: standalone)'),
    window.matchMedia('(display-mode: fullscreen)'),
    window.matchMedia('(display-mode: window-controls-overlay)'),
  ];
  for (const mq of queries) {
    mq.addEventListener?.('change', callback);
  }
  return () => {
    for (const mq of queries) {
      mq.removeEventListener?.('change', callback);
    }
  };
}

function subscribeStaticClient(): () => void {
  return () => undefined;
}

interface InstructionStep {
  icon: React.ComponentType<{ className?: string }>;
  content: React.ReactNode;
}

function getManualInstructions(platform: InstallPlatformInfo): {
  title: string;
  subtitle: string;
  steps: InstructionStep[];
  badgeIcon: React.ComponentType<{ className?: string }>;
} {
  if (platform.os === 'ios') {
    return {
      title: 'Add to Home Screen',
      subtitle: 'Install BTech Corner on iPhone or iPad (Safari)',
      badgeIcon: Smartphone,
      steps: [
        {
          icon: Share,
          content: (
            <>
              1. Tap the <strong className="text-[var(--text-primary)]">Share</strong> button in
              Safari&apos;s toolbar.
            </>
          ),
        },
        {
          icon: PlusSquare,
          content: (
            <>
              2. Scroll down and tap{' '}
              <strong className="text-[var(--text-primary)]">Add to Home Screen</strong>.
            </>
          ),
        },
        {
          icon: CheckCircle2,
          content: (
            <>
              3. Tap <strong className="text-[var(--text-primary)]">Add</strong> in the top-right
              corner to launch BTech Corner like an app.
            </>
          ),
        },
      ],
    };
  }

  if (platform.os === 'android') {
    const browserName = platform.browser === 'edge' ? 'Edge' : 'Chrome';
    return {
      title: 'Install on Android',
      subtitle: `Manual install steps for ${browserName}`,
      badgeIcon: Smartphone,
      steps: [
        {
          icon: MoreVertical,
          content: (
            <>
              1. Tap the <strong className="text-[var(--text-primary)]">Menu</strong> icon in{' '}
              {browserName}.
            </>
          ),
        },
        {
          icon: Download,
          content: (
            <>
              2. Choose <strong className="text-[var(--text-primary)]">Install app</strong> or{' '}
              <strong className="text-[var(--text-primary)]">Add to Home screen</strong>.
            </>
          ),
        },
        {
          icon: CheckCircle2,
          content: (
            <>
              3. Confirm <strong className="text-[var(--text-primary)]">Install</strong> to open
              BTech Corner in full-screen app mode.
            </>
          ),
        },
      ],
    };
  }

  if (platform.os === 'windows') {
    const browserName = platform.browser === 'edge' ? 'Microsoft Edge' : 'Google Chrome';
    const menuPath =
      platform.browser === 'edge'
        ? 'Apps → Install BTech Corner'
        : 'Cast, save, and share → Install page as app';
    return {
      title: 'Install on Windows',
      subtitle: `Pin BTech Corner as a desktop app in ${browserName}`,
      badgeIcon: Laptop,
      steps: [
        {
          icon: MonitorDown,
          content: (
            <>
              1. Click the <strong className="text-[var(--text-primary)]">Install</strong> icon on
              the right side of the address bar.
            </>
          ),
        },
        {
          icon: Menu,
          content: (
            <>
              2. Or open the browser menu and select{' '}
              <strong className="text-[var(--text-primary)]">{menuPath}</strong>.
            </>
          ),
        },
        {
          icon: CheckCircle2,
          content: (
            <>
              3. Click <strong className="text-[var(--text-primary)]">Install</strong> to launch it
              in its own Windows app window.
            </>
          ),
        },
      ],
    };
  }

  // macOS Safari vs Chrome/Edge
  if (platform.browser === 'safari') {
    return {
      title: 'Install on Mac',
      subtitle: 'Add BTech Corner to your Dock in Safari (macOS 14+)',
      badgeIcon: Laptop,
      steps: [
        {
          icon: Menu,
          content: (
            <>
              1. Open the <strong className="text-[var(--text-primary)]">File</strong> menu in
              Safari&apos;s top bar (or tap <strong className="text-[var(--text-primary)]">Share</strong>).
            </>
          ),
        },
        {
          icon: PlusSquare,
          content: (
            <>
              2. Select <strong className="text-[var(--text-primary)]">Add to Dock…</strong>.
            </>
          ),
        },
        {
          icon: CheckCircle2,
          content: (
            <>
              3. Click <strong className="text-[var(--text-primary)]">Add</strong> to open BTech
              Corner directly from your Mac Dock.
            </>
          ),
        },
      ],
    };
  }

  const macBrowserName = platform.browser === 'edge' ? 'Microsoft Edge' : 'Google Chrome';
  return {
    title: 'Install on Mac',
    subtitle: `Create a standalone app window in ${macBrowserName}`,
    badgeIcon: Laptop,
    steps: [
      {
        icon: MonitorDown,
        content: (
          <>
            1. Click the <strong className="text-[var(--text-primary)]">Install</strong> icon in the
            right end of the address bar.
          </>
        ),
      },
      {
        icon: Menu,
        content: (
          <>
            2. Or open the browser menu and select{' '}
            <strong className="text-[var(--text-primary)]">
              {platform.browser === 'edge'
                ? 'Apps → Install BTech Corner'
                : 'Cast, save, and share → Install page as app'}
            </strong>
            .
          </>
        ),
      },
      {
        icon: CheckCircle2,
        content: (
          <>
            3. Click <strong className="text-[var(--text-primary)]">Install</strong> to launch BTech
            Corner like a desktop app.
          </>
        ),
      },
    ],
  };
}

let cachedPlatformSnapshot: InstallPlatformInfo | null = null;
function getClientPlatformSnapshot(): InstallPlatformInfo {
  if (!cachedPlatformSnapshot) {
    cachedPlatformSnapshot = detectInstallPlatform();
  }
  return cachedPlatformSnapshot;
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedViaEvent, setInstalledViaEvent] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const detectedStandalone = useSyncExternalStore(
    subscribeDisplayMode,
    detectStandalone,
    () => false,
  );
  const platform = useSyncExternalStore(
    subscribeStaticClient,
    getClientPlatformSnapshot,
    () => DEFAULT_PLATFORM,
  );

  const isStandalone = detectedStandalone || installedViaEvent;
  const canInstallNative = Boolean(deferredPrompt) && !isStandalone;
  const canShowInstallAction =
    !isStandalone && (canInstallNative || platform.supportsManualGuide);

  // Register the single privacy-safe service worker strictly in production over HTTPS or localhost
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
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        registrationRef?.update().catch(() => undefined);
      }
    };

    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          registrationRef = reg;
          document.addEventListener('visibilitychange', onVisibility);
        })
        .catch(() => {
          // Silently ignore SW registration failures in restricted WebViews
        });
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
    }

    return () => {
      window.removeEventListener('load', register);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Capture beforeinstallprompt and appinstalled events without automatic popups
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalledViaEvent(true);
      setGuideOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  // Close guide on Escape
  useEffect(() => {
    if (!guideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideOpen]);

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt) return 'unavailable' as const;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      return choice.outcome;
    } catch {
      return 'unavailable' as const;
    }
  }, [deferredPrompt]);

  const handleInstallClick = useCallback(() => {
    if (isStandalone) return;
    if (deferredPrompt) {
      void triggerInstall();
    } else if (platform.supportsManualGuide) {
      setGuideOpen(true);
    }
  }, [deferredPrompt, isStandalone, platform.supportsManualGuide, triggerInstall]);

  const actionTitle = canInstallNative
    ? platform.os === 'windows'
      ? 'Install on Windows'
      : platform.os === 'mac'
        ? 'Install on Mac'
        : 'Install BTech Corner'
    : platform.label;

  const actionDescription = canInstallNative
    ? 'Launch in standalone app mode on this device'
    : platform.os === 'ios'
      ? 'Safari steps: Share → Add to Home Screen'
      : platform.os === 'mac' && platform.browser === 'safari'
        ? 'Safari steps: File → Add to Dock'
        : 'View browser install instructions';

  const manualGuide = getManualInstructions(platform);
  const BadgeIcon = manualGuide.badgeIcon;

  return (
    <PwaInstallContext.Provider
      value={{
        isStandalone,
        platform,
        canInstallNative,
        canShowInstallAction,
        actionTitle,
        actionDescription,
        triggerInstall,
        handleInstallClick,
      }}
    >
      {children}

      {/* On-demand cross-platform manual install instructions dialog (never shown automatically) */}
      {guideOpen && !isStandalone && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={manualGuide.title}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/45 p-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGuideOpen(false);
          }}
        >
          <div className="liquid-panel-strong w-full max-w-sm space-y-4 rounded-3xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--glass-stroke)] bg-white p-1.5">
                  <Image
                    src="/images/btech-corner-mark.png"
                    alt="BTech Corner"
                    width={32}
                    height={32}
                    className="h-8 w-8 object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="flex items-center gap-1.5 font-serif text-lg font-medium text-[var(--text-primary)]">
                    <BadgeIcon className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <span className="truncate">{manualGuide.title}</span>
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">{manualGuide.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close installation instructions"
                className="shrink-0 rounded-full p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <ol className="space-y-2.5 text-sm text-[var(--text-secondary)]">
              {manualGuide.steps.map((step, index) => {
                const StepIcon = step.icon;
                return (
                  <li
                    key={index}
                    className="flex items-center gap-3 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                      <StepIcon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="leading-snug">{step.content}</span>
                  </li>
                );
              })}
            </ol>

            <LiquidButton
              type="button"
              variant="primary"
              size="md"
              onClick={() => setGuideOpen(false)}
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
