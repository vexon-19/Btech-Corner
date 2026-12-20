'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
} from 'react';
import type { AccentColor, ThemeMode } from '@/types';
import {
  ACCENT_STORAGE_KEY,
  DARK_WAVE_STORAGE_KEY,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_DARK_WAVE_BG,
  DEFAULT_THEME_MODE,
  THEME_STORAGE_KEY,
} from '@/config/theme';

interface ThemeSnapshot {
  mode: ThemeMode;
  accent: AccentColor;
  resolvedTheme: 'light' | 'dark';
  animatedDarkBg: boolean;
}

interface ThemeContextValue extends ThemeSnapshot {
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: AccentColor) => void;
  setAnimatedDarkBg: (enabled: boolean) => void;
  applyAccountPreferences: (prefs: { mode: ThemeMode; accent: AccentColor }) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const VALID_MODES: ThemeMode[] = ['light', 'dark', 'system'];
const VALID_ACCENTS: AccentColor[] = ['blue', 'violet', 'emerald', 'orange'];

const SERVER_SNAPSHOT: ThemeSnapshot = {
  mode: DEFAULT_THEME_MODE,
  accent: DEFAULT_ACCENT_COLOR,
  resolvedTheme: 'light',
  animatedDarkBg: DEFAULT_DARK_WAVE_BG,
};

let cachedClientSnapshot: ThemeSnapshot = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

function resolveSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readSnapshotFromStorage(): ThemeSnapshot {
  if (typeof window === 'undefined') return SERVER_SNAPSHOT;

  let mode: ThemeMode = DEFAULT_THEME_MODE;
  let accent: AccentColor = DEFAULT_ACCENT_COLOR;
  let animatedDarkBg: boolean = DEFAULT_DARK_WAVE_BG;

  try {
    const rawMode = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
    const rawAccent = localStorage.getItem(ACCENT_STORAGE_KEY) as AccentColor | null;
    const rawWave = localStorage.getItem(DARK_WAVE_STORAGE_KEY);
    if (rawMode && VALID_MODES.includes(rawMode)) mode = rawMode;
    if (rawAccent && VALID_ACCENTS.includes(rawAccent)) accent = rawAccent;
    if (rawWave !== null) animatedDarkBg = rawWave === 'true';
  } catch {
    // Ignore restricted storage access
  }

  const resolvedTheme = mode === 'system' ? resolveSystemTheme() : mode;

  if (
    cachedClientSnapshot.mode === mode &&
    cachedClientSnapshot.accent === accent &&
    cachedClientSnapshot.resolvedTheme === resolvedTheme &&
    cachedClientSnapshot.animatedDarkBg === animatedDarkBg
  ) {
    return cachedClientSnapshot;
  }

  cachedClientSnapshot = { mode, accent, resolvedTheme, animatedDarkBg };
  return cachedClientSnapshot;
}

function applyThemeToDOM(snapshot: ThemeSnapshot) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', snapshot.resolvedTheme);
  root.setAttribute('data-theme-mode', snapshot.mode);
  root.setAttribute('data-accent', snapshot.accent);
  root.setAttribute('data-dark-wave', snapshot.animatedDarkBg ? 'on' : 'off');
  if (snapshot.resolvedTheme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

function emitThemeChange() {
  const next = readSnapshotFromStorage();
  applyThemeToDOM(next);
  listeners.forEach((listener) => listener());
}

function subscribeThemeStore(callback: () => void) {
  listeners.add(callback);

  const mediaQuery =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

  const handleSystemChange = () => emitThemeChange();
  const handleStorageChange = (event: StorageEvent) => {
    if (
      event.key === THEME_STORAGE_KEY ||
      event.key === ACCENT_STORAGE_KEY ||
      event.key === DARK_WAVE_STORAGE_KEY
    ) {
      emitThemeChange();
    }
  };

  mediaQuery?.addEventListener('change', handleSystemChange);
  window.addEventListener('storage', handleStorageChange);

  return () => {
    listeners.delete(callback);
    mediaQuery?.removeEventListener('change', handleSystemChange);
    window.removeEventListener('storage', handleStorageChange);
  };
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeThemeStore,
    readSnapshotFromStorage,
    () => SERVER_SNAPSHOT,
  );
  const hasAuthenticatedSession = useRef(false);

  useEffect(() => {
    applyThemeToDOM(snapshot);
  }, [snapshot]);

  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const loadPreferences = (allowRetry: boolean) => {
      fetch('/api/preferences', { cache: 'no-store' })
        .then(async (res) => {
          if (!active || !res.ok) return;
          const payload = (await res.json()) as {
            authenticated?: boolean;
            preferences?: { mode: ThemeMode; accent: AccentColor };
            preferencesStatus?: 'loaded' | 'unavailable';
            retryable?: boolean;
          };
          if (!payload.authenticated || !payload.preferences) return;
          hasAuthenticatedSession.current = true;

          // Never overwrite saved localStorage theme with server fallback defaults
          // when user_preferences was temporarily unavailable.
          if (payload.preferencesStatus === 'unavailable') {
            if (allowRetry && payload.retryable && active) {
              retryTimer = setTimeout(() => {
                if (active) loadPreferences(false);
              }, 5_000);
            }
            return;
          }

          try {
            localStorage.setItem(THEME_STORAGE_KEY, payload.preferences.mode);
            localStorage.setItem(ACCENT_STORAGE_KEY, payload.preferences.accent);
          } catch {
            // Ignore restricted storage
          }
          emitThemeChange();
        })
        .catch(() => {
          // Ignore network errors for guest browsing
        });
    };

    loadPreferences(true);

    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  const persistRemote = useCallback((mode: ThemeMode, accent: AccentColor) => {
    if (!hasAuthenticatedSession.current) return;
    fetch('/api/preferences', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, accent }),
    }).catch(() => {
      // Ignore transient sync error; local preference remains saved
    });
  }, []);

  const applyAccountPreferences = useCallback((prefs: { mode: ThemeMode; accent: AccentColor }) => {
    hasAuthenticatedSession.current = true;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, prefs.mode);
      localStorage.setItem(ACCENT_STORAGE_KEY, prefs.accent);
    } catch {
      // Ignore storage restriction
    }
    emitThemeChange();
  }, []);

  const setMode = useCallback(
    (nextMode: ThemeMode) => {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, nextMode);
      } catch {
        // Ignore storage write restriction
      }
      emitThemeChange();
      persistRemote(nextMode, readSnapshotFromStorage().accent);
    },
    [persistRemote],
  );

  const setAccent = useCallback(
    (nextAccent: AccentColor) => {
      try {
        localStorage.setItem(ACCENT_STORAGE_KEY, nextAccent);
      } catch {
        // Ignore storage write restriction
      }
      emitThemeChange();
      persistRemote(readSnapshotFromStorage().mode, nextAccent);
    },
    [persistRemote],
  );

  const setAnimatedDarkBg = useCallback((enabled: boolean) => {
    try {
      localStorage.setItem(DARK_WAVE_STORAGE_KEY, String(enabled));
    } catch {
      // Ignore storage write restriction
    }
    emitThemeChange();
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        ...snapshot,
        setMode,
        setAccent,
        setAnimatedDarkBg,
        applyAccountPreferences,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemePreferences(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useThemePreferences must be used within a ThemeProvider');
  }
  return ctx;
}
