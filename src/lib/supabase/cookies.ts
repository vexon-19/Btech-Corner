import type { NextResponse } from 'next/server';
import type { UserRole } from '@/types/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import {
  supabaseAuthRequest,
  type SupabaseAuthSession,
  type SupabaseAuthUser,
} from '@/lib/supabase/rest';

export const ACCESS_TOKEN_COOKIE = 'bc_access_token';
export const REFRESH_TOKEN_COOKIE = 'bc_refresh_token';
export const REMEMBER_COOKIE = 'bc_session_remember';

const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

export const AUTH_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
  Vary: 'Cookie',
} as const;

export function getRoleRedirectPath(role: UserRole): string {
  if (role === 'admin' || role === 'super_admin') return '/admin';
  if (role === 'moderator') return '/moderator';
  return '/dashboard';
}

export function setSessionCookies(
  response: NextResponse,
  session: { access_token: string; refresh_token: string; expires_in?: number },
  rememberMe: boolean,
) {
  const isProd = process.env.NODE_ENV === 'production';

  response.cookies.set(ACCESS_TOKEN_COOKIE, session.access_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    ...(rememberMe ? { maxAge: Math.max(session.expires_in ?? 3600, 3600) } : {}),
  });

  response.cookies.set(REFRESH_TOKEN_COOKIE, session.refresh_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    ...(rememberMe ? { maxAge: THIRTY_DAYS_SECONDS } : {}),
  });

  response.cookies.set(REMEMBER_COOKIE, rememberMe ? '1' : '0', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    ...(rememberMe ? { maxAge: THIRTY_DAYS_SECONDS } : {}),
  });
}

export function clearSessionCookies(response: NextResponse) {
  response.cookies.set(ACCESS_TOKEN_COOKIE, '', { path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax' });
  response.cookies.set(REFRESH_TOKEN_COOKIE, '', { path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax' });
  response.cookies.set(REMEMBER_COOKIE, '', { path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax' });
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

export async function resolveVerifiedToken(
  accessToken: string | undefined,
  refreshToken: string | undefined,
): Promise<{
  user: SupabaseAuthUser;
  accessToken: string;
  refreshedSession: SupabaseAuthSession | null;
} | null> {
  if (!isSupabaseConfigured()) return null;

  if (accessToken && !isJwtTokenExpired(accessToken)) {
    const userRes = await supabaseAuthRequest<SupabaseAuthUser>('/user', {
      method: 'GET',
      accessToken,
    });
    if (userRes.data?.id) {
      return { user: userRes.data, accessToken, refreshedSession: null };
    }
  }

  if (refreshToken) {
    const refreshRes = await supabaseAuthRequest<SupabaseAuthSession>(
      '/token?grant_type=refresh_token',
      {
        method: 'POST',
        body: { refresh_token: refreshToken },
      },
    );
    if (refreshRes.data?.access_token && refreshRes.data.user?.id) {
      return {
        user: refreshRes.data.user,
        accessToken: refreshRes.data.access_token,
        refreshedSession: refreshRes.data,
      };
    }

    if (process.env.NODE_ENV === 'development' && refreshRes.error) {
      console.warn('[BTech Corner Auth Refresh Warning]', {
        status: refreshRes.status,
        code: refreshRes.code ?? null,
        message: refreshRes.error,
      });
    }
  }

  return null;
}
