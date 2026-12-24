import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { NextResponse } from 'next/server';
import type { UserRole } from '@/types/auth';
import { getSupabaseConfig, isSupabaseConfigured } from '@/lib/supabase/config';
import {
  supabaseAuthRequest,
  type SupabaseAuthSession,
  type SupabaseAuthUser,
} from '@/lib/supabase/rest';

export const ACCESS_TOKEN_COOKIE = 'bc_access_token';
export const REFRESH_TOKEN_COOKIE = 'bc_refresh_token';
export const REMEMBER_COOKIE = 'bc_session_remember';
export const SUPABASE_AUTH_COOKIE_RE = /^sb-[a-z0-9-]+-auth-token(?:\.(\d+))?$/i;

export const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;
const REFRESH_CACHE_TTL_MS = 15_000;
const REFRESH_CACHE_MAX_ENTRIES = 200;

export const AUTH_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
  Vary: 'Cookie',
} as const;

export interface SimpleCookie {
  name: string;
  value: string;
}

export interface ResolvedAuthResult {
  user: SupabaseAuthUser;
  accessToken: string;
  refreshedSession: SupabaseAuthSession | null;
}

export type DetailedAuthResolution =
  | { status: 'authenticated'; result: ResolvedAuthResult }
  | { status: 'invalid'; statusCode: number; code: string | null }
  | { status: 'transient_error'; statusCode: number; message: string }
  | { status: 'no_credentials' };

type RefreshAttemptOutcome =
  | { status: 'authenticated'; user: SupabaseAuthUser; session: SupabaseAuthSession }
  | { status: 'invalid'; statusCode: number; code: string | null }
  | { status: 'transient_error'; statusCode: number; message: string };

interface RefreshCoordinatorState {
  inflight: Map<string, Promise<RefreshAttemptOutcome>>;
  recent: Map<string, { user: SupabaseAuthUser; session: SupabaseAuthSession; expiresAt: number }>;
}

const REFRESH_STATE_KEY = '__btechCornerAuthRefreshCoordinator';

function getRefreshCoordinator(): RefreshCoordinatorState {
  const g = globalThis as unknown as Record<string, RefreshCoordinatorState | undefined>;
  if (!g[REFRESH_STATE_KEY]) {
    g[REFRESH_STATE_KEY] = {
      inflight: new Map(),
      recent: new Map(),
    };
  }
  return g[REFRESH_STATE_KEY];
}

function isTransientHttpStatus(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

function isDefinitiveInvalidToken(
  status: number,
  code?: string | null,
  message?: string | null,
): boolean {
  if (status === 401 || status === 403) return true;
  if (
    code === 'refresh_token_not_found' ||
    code === 'refresh_token_already_used' ||
    code === 'session_not_found' ||
    code === 'invalid_grant' ||
    code === 'invalid_refresh_token' ||
    code === 'bad_jwt' ||
    code === 'otp_expired' ||
    code === 'user_not_found'
  ) {
    return true;
  }
  if (status === 400) {
    const lower = (message ?? '').toLowerCase();
    if (
      lower.includes('refresh token') ||
      lower.includes('invalid grant') ||
      lower.includes('session not found') ||
      lower.includes('jwt')
    ) {
      return true;
    }
  }
  return false;
}

async function hashTokenForCoordinator(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function pruneRecentRefreshes(state: RefreshCoordinatorState, now: number) {
  for (const [key, entry] of state.recent) {
    if (entry.expiresAt <= now) {
      state.recent.delete(key);
    }
  }
  while (state.recent.size >= REFRESH_CACHE_MAX_ENTRIES) {
    const oldestKey = state.recent.keys().next().value;
    if (!oldestKey) break;
    state.recent.delete(oldestKey);
  }
}

export function shouldUseSecureCookie(request?: Request): boolean {
  if (process.env.NODE_ENV !== 'production') {
    return false;
  }
  if (!request) {
    return true;
  }
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (forwardedProto === 'https') {
    return true;
  }
  try {
    const url = new URL(request.url);
    const isLoopback =
      url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1';
    if (url.protocol === 'http:' && isLoopback) {
      return false;
    }
  } catch {
    return true;
  }
  return true;
}

export function normalizeSsrCookieOptions(
  options: CookieOptions,
  value: string,
  rememberMe: boolean,
  secure: boolean,
): CookieOptions {
  const normalized: CookieOptions = {
    ...options,
    path: options.path ?? '/',
    sameSite: options.sameSite ?? 'lax',
    secure,
  };
  if (value === '' || normalized.maxAge === 0) {
    return normalized;
  }
  if (rememberMe) {
    // Guarantee persistent cookies survive closing the installed Android/iOS PWA from Recent Apps.
    const existingMaxAge = typeof normalized.maxAge === 'number' ? normalized.maxAge : 0;
    normalized.maxAge = Math.max(existingMaxAge, THIRTY_DAYS_SECONDS);
    normalized.expires = new Date(Date.now() + normalized.maxAge * 1000);
  } else {
    delete normalized.maxAge;
    delete normalized.expires;
  }
  return normalized;
}

export function hasAnyAuthCookie(cookieList: SimpleCookie[]): boolean {
  return cookieList.some((c) => {
    if (!c.value) return false;
    if (c.name === ACCESS_TOKEN_COOKIE || c.name === REFRESH_TOKEN_COOKIE) return true;
    return SUPABASE_AUTH_COOKIE_RE.test(c.name);
  });
}

function decodeBase64UrlToUtf8(input: string): string | null {
  try {
    const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const binary = atob(base64 + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function extractSsrTokensFromCookies(
  cookieList: SimpleCookie[],
): { storageKey: string; accessToken?: string; refreshToken?: string } | null {
  const groups = new Map<string, { index: number; value: string }[]>();

  for (const c of cookieList) {
    if (!c.value) continue;
    const match = c.name.match(/^(sb-[a-z0-9-]+-auth-token)(?:\.(\d+))?$/i);
    if (!match) continue;
    const baseKey = match[1];
    const index = match[2] ? Number.parseInt(match[2], 10) : -1;
    const list = groups.get(baseKey) ?? [];
    list.push({ index, value: c.value });
    groups.set(baseKey, list);
  }

  for (const [storageKey, parts] of groups) {
    parts.sort((a, b) => a.index - b.index);
    const combined = parts.map((p) => p.value).join('');
    const jsonStr = combined.startsWith('base64-')
      ? decodeBase64UrlToUtf8(combined.slice('base64-'.length))
      : combined;
    if (!jsonStr) continue;
    try {
      const parsed = JSON.parse(jsonStr) as {
        access_token?: unknown;
        refresh_token?: unknown;
      };
      const accessToken =
        typeof parsed.access_token === 'string' && parsed.access_token
          ? parsed.access_token
          : undefined;
      const refreshToken =
        typeof parsed.refresh_token === 'string' && parsed.refresh_token
          ? parsed.refresh_token
          : undefined;
      if (accessToken || refreshToken) {
        return { storageKey, accessToken, refreshToken };
      }
    } catch {
      continue;
    }
  }

  return null;
}

export function getRoleRedirectPath(role: UserRole): string {
  if (role === 'admin' || role === 'super_admin') return '/admin';
  if (role === 'moderator') return '/moderator';
  return '/dashboard';
}

export function setSessionCookies(
  response: NextResponse,
  session: { access_token: string; refresh_token: string; expires_in?: number },
  rememberMe: boolean,
  options?: { secure?: boolean },
) {
  const secure = options?.secure ?? process.env.NODE_ENV === 'production';

  response.cookies.set(ACCESS_TOKEN_COOKIE, session.access_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    ...(rememberMe ? { maxAge: Math.max(session.expires_in ?? 3600, 3600) } : {}),
  });

  response.cookies.set(REFRESH_TOKEN_COOKIE, session.refresh_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    ...(rememberMe ? { maxAge: THIRTY_DAYS_SECONDS } : {}),
  });

  response.cookies.set(REMEMBER_COOKIE, rememberMe ? '1' : '0', {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    ...(rememberMe ? { maxAge: THIRTY_DAYS_SECONDS } : {}),
  });
}

export function clearSessionCookies(
  response: NextResponse,
  options?: { secure?: boolean },
) {
  const secure = options?.secure ?? process.env.NODE_ENV === 'production';
  response.cookies.set(ACCESS_TOKEN_COOKIE, '', {
    path: '/',
    maxAge: 0,
    httpOnly: true,
    sameSite: 'lax',
    secure,
  });
  response.cookies.set(REFRESH_TOKEN_COOKIE, '', {
    path: '/',
    maxAge: 0,
    httpOnly: true,
    sameSite: 'lax',
    secure,
  });
  response.cookies.set(REMEMBER_COOKIE, '', {
    path: '/',
    maxAge: 0,
    httpOnly: true,
    sameSite: 'lax',
    secure,
  });
}

export function clearAllAuthCookies(
  response: NextResponse,
  existingCookies: SimpleCookie[],
  options?: { secure?: boolean },
) {
  const secure = options?.secure ?? process.env.NODE_ENV === 'production';
  clearSessionCookies(response, { secure });
  for (const existing of existingCookies) {
    if (SUPABASE_AUTH_COOKIE_RE.test(existing.name)) {
      response.cookies.set(existing.name, '', {
        path: '/',
        maxAge: 0,
        sameSite: 'lax',
        secure,
      });
    }
  }
}

export function getJwtFreshnessTimestamp(accessToken?: string): number {
  if (!accessToken) return 0;
  const parts = accessToken.split('.');
  if (parts.length !== 3) return 0;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const payload = JSON.parse(json) as { iat?: unknown; exp?: unknown };
    if (typeof payload.iat === 'number') return payload.iat;
    if (typeof payload.exp === 'number') return payload.exp;
    return 0;
  } catch {
    return 0;
  }
}

export function isJwtTokenExpired(accessToken: string, skewSeconds = 15): boolean {
  const parts = accessToken.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const payload = JSON.parse(json) as { exp?: unknown };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp <= Math.floor(Date.now() / 1000) + skewSeconds;
  } catch {
    return false;
  }
}

async function refreshSessionSingleFlight(refreshToken: string): Promise<RefreshAttemptOutcome> {
  const state = getRefreshCoordinator();
  const key = await hashTokenForCoordinator(refreshToken);
  const now = Date.now();

  const cached = state.recent.get(key);
  if (cached && cached.expiresAt > now) {
    return { status: 'authenticated', user: cached.user, session: cached.session };
  }

  const inflight = state.inflight.get(key);
  if (inflight) {
    return inflight;
  }

  const promise: Promise<RefreshAttemptOutcome> = (async (): Promise<RefreshAttemptOutcome> => {
    const refreshRes = await supabaseAuthRequest<SupabaseAuthSession>(
      '/token?grant_type=refresh_token',
      {
        method: 'POST',
        body: { refresh_token: refreshToken },
      },
    );

    if (refreshRes.data?.access_token && refreshRes.data.user?.id) {
      pruneRecentRefreshes(state, Date.now());
      state.recent.set(key, {
        user: refreshRes.data.user,
        session: refreshRes.data,
        expiresAt: Date.now() + REFRESH_CACHE_TTL_MS,
      });
      return {
        status: 'authenticated',
        user: refreshRes.data.user,
        session: refreshRes.data,
      };
    }

    if (process.env.NODE_ENV === 'development' && refreshRes.error) {
      console.warn('[BTech Corner Auth Refresh Warning]', {
        status: refreshRes.status,
        code: refreshRes.code ?? null,
        message: refreshRes.error,
      });
    }

    if (!isDefinitiveInvalidToken(refreshRes.status, refreshRes.code, refreshRes.error)) {
      return {
        status: 'transient_error',
        statusCode: refreshRes.status,
        message: refreshRes.error || 'Temporary authentication service error.',
      };
    }

    return {
      status: 'invalid',
      statusCode: refreshRes.status || 401,
      code: refreshRes.code ?? null,
    };
  })().finally(() => {
    state.inflight.delete(key);
  });

  state.inflight.set(key, promise);
  return promise;
}

export async function resolveVerifiedTokenDetailed(
  accessToken: string | undefined,
  refreshToken: string | undefined,
  skewSeconds = 15,
): Promise<DetailedAuthResolution> {
  if (!isSupabaseConfigured()) return { status: 'no_credentials' };

  if (!accessToken && !refreshToken) {
    return { status: 'no_credentials' };
  }

  let sawRejectedAccess = false;

  if (accessToken && !isJwtTokenExpired(accessToken, skewSeconds)) {
    const userRes = await supabaseAuthRequest<SupabaseAuthUser>('/user', {
      method: 'GET',
      accessToken,
    });
    if (userRes.data?.id) {
      return {
        status: 'authenticated',
        result: { user: userRes.data, accessToken, refreshedSession: null },
      };
    }
    if (isTransientHttpStatus(userRes.status)) {
      return {
        status: 'transient_error',
        statusCode: userRes.status,
        message: userRes.error || 'Temporary authentication service error.',
      };
    }
    sawRejectedAccess = true;
  }

  if (refreshToken) {
    const outcome = await refreshSessionSingleFlight(refreshToken);
    if (outcome.status === 'authenticated') {
      return {
        status: 'authenticated',
        result: {
          user: outcome.user,
          accessToken: outcome.session.access_token,
          refreshedSession: outcome.session,
        },
      };
    }
    return outcome;
  }

  if (sawRejectedAccess || accessToken) {
    return { status: 'invalid', statusCode: 401, code: 'expired_access_token' };
  }

  return { status: 'no_credentials' };
}

export async function resolveVerifiedToken(
  accessToken: string | undefined,
  refreshToken: string | undefined,
): Promise<ResolvedAuthResult | null> {
  const outcome = await resolveVerifiedTokenDetailed(accessToken, refreshToken);
  return outcome.status === 'authenticated' ? outcome.result : null;
}

export async function resolveFromCookiesDetailed(
  cookieList: SimpleCookie[],
  skewSeconds = 30,
): Promise<DetailedAuthResolution> {
  if (!isSupabaseConfigured()) return { status: 'no_credentials' };
  if (!hasAnyAuthCookie(cookieList)) return { status: 'no_credentials' };

  const bcAccess = cookieList.find((c) => c.name === ACCESS_TOKEN_COOKIE)?.value;
  const bcRefresh = cookieList.find((c) => c.name === REFRESH_TOKEN_COOKIE)?.value;
  const ssrTokens = extractSsrTokensFromCookies(cookieList);

  const bcFreshness = getJwtFreshnessTimestamp(bcAccess);
  const ssrFreshness = getJwtFreshnessTimestamp(ssrTokens?.accessToken);
  const preferSsr = ssrFreshness > bcFreshness;

  const bcValid = Boolean(bcAccess && !isJwtTokenExpired(bcAccess, skewSeconds));
  const ssrValid = Boolean(ssrTokens?.accessToken && !isJwtTokenExpired(ssrTokens.accessToken, skewSeconds));

  const candidateAccess = preferSsr
    ? ssrValid
      ? ssrTokens?.accessToken
      : bcValid
        ? bcAccess
        : undefined
    : bcValid
      ? bcAccess
      : ssrValid
        ? ssrTokens?.accessToken
        : undefined;

  // Prefer the refresh token belonging to whichever cookie pair holds the fresher JWT
  const primaryRefresh = preferSsr
    ? ssrTokens?.refreshToken || bcRefresh
    : bcRefresh || ssrTokens?.refreshToken;
  const alternateRefresh =
    bcRefresh && ssrTokens?.refreshToken && ssrTokens.refreshToken !== bcRefresh
      ? preferSsr
        ? bcRefresh
        : ssrTokens.refreshToken
      : undefined;

  const firstAttempt = await resolveVerifiedTokenDetailed(
    candidateAccess,
    primaryRefresh,
    skewSeconds,
  );
  if (firstAttempt.status === 'authenticated' || firstAttempt.status === 'transient_error') {
    return firstAttempt;
  }

  if (alternateRefresh) {
    return resolveVerifiedTokenDetailed(undefined, alternateRefresh, skewSeconds);
  }

  return firstAttempt;
}

export async function buildSyncedSsrCookies(
  existingCookies: SimpleCookie[],
  session: { access_token: string; refresh_token: string },
  rememberMe: boolean,
  secure: boolean,
): Promise<{ name: string; value: string; options: CookieOptions }[]> {
  const cfg = getSupabaseConfig();
  if (!cfg) return [];

  const captured: { name: string; value: string; options: CookieOptions }[] = [];
  const supabase = createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return existingCookies;
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        captured.length = 0;
        for (const item of cookiesToSet) {
          captured.push({
            name: item.name,
            value: item.value,
            options: normalizeSsrCookieOptions(item.options, item.value, rememberMe, secure),
          });
        }
      },
    },
  });

  const { error } = await supabase.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });

  if (error) {
    if (process.env.NODE_ENV === 'development') {
      console.warn('[BTech Corner SSR Cookie Sync Warning]', error.message);
    }
    return [];
  }

  return captured;
}
