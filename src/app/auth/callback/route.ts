import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { UserRole } from '@/types/auth';
import { sanitizeInternalRedirectPath } from '@/lib/safe-redirect';
import {
  getRequestOrigin,
  getSupabaseConfig,
  isSupabaseAdminConfigured,
} from '@/lib/supabase/config';
import {
  AUTH_NO_STORE_HEADERS,
  clearSessionCookies,
  normalizeSsrCookieOptions,
  setSessionCookies,
  shouldUseSecureCookie,
} from '@/lib/supabase/cookies';
import { OAUTH_NEXT_COOKIE } from '@/lib/supabase/oauth';
import { supabaseRestRequest } from '@/lib/supabase/rest';

interface CallbackProfileRow {
  id: string;
  role: UserRole;
  is_suspended: boolean;
  email_verified: boolean;
}

const CANONICAL_PRODUCTION_ORIGIN = 'https://btech-corner.vercel.app';
const LEGACY_TEAM_ALIAS_HOSTS = new Set([
  'btech-corner-shivanshusoni67-devs-projects.vercel.app',
]);

function isTransientHttpStatus(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

function logCallbackDiagnostic(
  level: 'warn' | 'error',
  event: string,
  meta: Record<string, unknown>,
) {
  const line = `[BTech Corner /auth/callback ${event}] ${JSON.stringify(meta)}`;
  if (level === 'error') {
    console.error(line);
  } else {
    console.warn(line);
  }
}

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const origin = getRequestOrigin(request);
  const secure = shouldUseSecureCookie(request);
  const incomingHost = (
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    request.headers.get('host')?.split(':')[0]?.trim() ||
    reqUrl.hostname
  )
    .toLowerCase()
    .replace(/:\d+$/, '');
  const code = reqUrl.searchParams.get('code');
  const errorDesc =
    reqUrl.searchParams.get('error_description') || reqUrl.searchParams.get('error');

  const applyNoStore = (res: NextResponse) => {
    res.headers.set('Cache-Control', AUTH_NO_STORE_HEADERS['Cache-Control']);
    res.headers.set('Pragma', AUTH_NO_STORE_HEADERS.Pragma);
    res.headers.set('Vary', AUTH_NO_STORE_HEADERS.Vary);
    return res;
  };

  if (errorDesc) {
    logCallbackDiagnostic('warn', 'provider_error', {
      host: incomingHost,
      error: reqUrl.searchParams.get('error'),
      errorDescription: reqUrl.searchParams.get('error_description'),
    });
    const loginErr = new URL('/login', origin);
    loginErr.searchParams.set('oauth_error', errorDesc);
    const errRes = NextResponse.redirect(loginErr, 303);
    errRes.cookies.set(OAUTH_NEXT_COOKIE, '', { path: '/', maxAge: 0, sameSite: 'lax', secure });
    return applyNoStore(errRes);
  }

  const cfg = getSupabaseConfig();
  if (!cfg) {
    const loginErr = new URL('/login', origin);
    loginErr.searchParams.set('oauth_error', 'Supabase environment variables are not configured.');
    return applyNoStore(NextResponse.redirect(loginErr, 303));
  }

  if (!code) {
    // Hash-fragment / non-PKCE fallback
    return applyNoStore(NextResponse.redirect(new URL('/auth/confirm', origin), 303));
  }

  const cookieStore = await cookies();
  const authCookieNames = cookieStore
    .getAll()
    .map((c) => c.name)
    .filter((name) => name.startsWith('sb-') || name.startsWith('bc_'));
  const hasCodeVerifierCookie = authCookieNames.some((name) =>
    name.includes('code-verifier'),
  );

  // If Supabase returned ?code= to the legacy team alias without a PKCE verifier cookie
  // on that host, forward to the canonical production origin where the verifier cookie lives.
  if (LEGACY_TEAM_ALIAS_HOSTS.has(incomingHost) && !hasCodeVerifierCookie) {
    logCallbackDiagnostic('warn', 'legacy_host_forward', {
      host: incomingHost,
      hasCode: true,
      hasCodeVerifierCookie: false,
      authCookieNames,
    });
    return applyNoStore(
      NextResponse.redirect(
        new URL(`/auth/callback${reqUrl.search}`, CANONICAL_PRODUCTION_ORIGIN),
        307,
      ),
    );
  }

  const cookiesToApply: { name: string; value: string; options: CookieOptions }[] = [];

  const supabase = createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToApply.push(...cookiesToSet);
      },
    },
  });

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  const attachAuthCookies = (res: NextResponse) => {
    cookiesToApply.forEach(({ name, value, options }) => {
      res.cookies.set(name, value, normalizeSsrCookieOptions(options, value, true, secure));
    });
  };

  if (error || !data?.session || !data?.user) {
    logCallbackDiagnostic('error', 'exchange_failed', {
      host: incomingHost,
      origin,
      hasCode: true,
      hasCodeVerifierCookie,
      authCookieNames,
      status: error?.status ?? null,
      code: error?.code ?? null,
      message: error?.message ?? 'No session returned.',
    });
    const loginErr = new URL('/login', origin);
    loginErr.searchParams.set(
      'oauth_error',
      process.env.NODE_ENV === 'development'
        ? `OAuth code exchange failed: ${error?.message || 'No session returned.'}`
        : 'Could not complete social sign-in verification. Please try again.',
    );
    const errRes = NextResponse.redirect(loginErr, 303);
    attachAuthCookies(errRes);
    errRes.cookies.set(OAUTH_NEXT_COOKIE, '', { path: '/', maxAge: 0, sameSite: 'lax', secure });
    return applyNoStore(errRes);
  }

  const session = data.session;
  const userId = data.user.id;

  const rawSavedNext =
    reqUrl.searchParams.get('next') || cookieStore.get(OAUTH_NEXT_COOKIE)?.value;
  const safeNext = sanitizeInternalRedirectPath(rawSavedNext, '');

  let profileRes = await supabaseRestRequest<CallbackProfileRow[]>(
    `/profiles?id=eq.${encodeURIComponent(userId)}&select=id,role,is_suspended,email_verified`,
    { accessToken: session.access_token, maxRetries: 2 },
  );

  // Brief retry once if a transient network or 5xx error interrupts profile lookup.
  if (profileRes.error && isTransientHttpStatus(profileRes.status)) {
    profileRes = await supabaseRestRequest<CallbackProfileRow[]>(
      `/profiles?id=eq.${encodeURIComponent(userId)}&select=id,role,is_suspended,email_verified`,
      { accessToken: session.access_token, maxRetries: 1 },
    );
  }

  if (profileRes.error) {
    logCallbackDiagnostic('error', 'profile_lookup_failed', {
      host: incomingHost,
      status: profileRes.status,
      code: profileRes.code ?? null,
      message: profileRes.error,
      transient: isTransientHttpStatus(profileRes.status),
    });

    // Transient database failure: preserve the valid authenticated session cookies and
    // proceed to the target route (which renders a retry state instead of bouncing to /login).
    if (isTransientHttpStatus(profileRes.status)) {
      const target = safeNext || '/';
      const res = NextResponse.redirect(new URL(target, origin), 303);
      attachAuthCookies(res);
      setSessionCookies(res, session, true, { secure });
      res.cookies.set(OAUTH_NEXT_COOKIE, '', { path: '/', maxAge: 0, sameSite: 'lax', secure });
      return applyNoStore(res);
    }

    // Permanent profile lookup error: clear cookies before returning to /login so
    // /login does not bounce the user right back into an infinite redirect loop.
    const loginErr = new URL('/login', origin);
    loginErr.searchParams.set(
      'oauth_error',
      process.env.NODE_ENV === 'development'
        ? `Authenticated via OAuth, but database profile lookup failed: ${profileRes.error}`
        : 'Account authenticated, but academic profile lookup failed. Ensure database migrations are applied.',
    );
    const errRes = NextResponse.redirect(loginErr, 303);
    attachAuthCookies(errRes);
    clearSessionCookies(errRes, { secure });
    errRes.cookies.set(OAUTH_NEXT_COOKIE, '', { path: '/', maxAge: 0, sameSite: 'lax', secure });
    return applyNoStore(errRes);
  }

  const profile = profileRes.data?.[0];

  if (!profile) {
    const onboardingTarget = safeNext
      ? `/onboarding?next=${encodeURIComponent(safeNext)}`
      : '/onboarding';
    const res = NextResponse.redirect(new URL(onboardingTarget, origin), 303);
    attachAuthCookies(res);
    setSessionCookies(res, session, true, { secure });
    res.cookies.set(OAUTH_NEXT_COOKIE, '', { path: '/', maxAge: 0, sameSite: 'lax', secure });
    return applyNoStore(res);
  }

  if (profile.is_suspended) {
    await supabase.auth.signOut({ scope: 'local' });
    const suspendedUrl = new URL('/login', origin);
    suspendedUrl.searchParams.set(
      'oauth_error',
      'This account has been suspended by an administrator.',
    );
    const res = NextResponse.redirect(suspendedUrl, 303);
    attachAuthCookies(res);
    clearSessionCookies(res, { secure });
    res.cookies.set(OAUTH_NEXT_COOKIE, '', { path: '/', maxAge: 0, sameSite: 'lax', secure });
    return applyNoStore(res);
  }

  if (!profile.email_verified && isSupabaseAdminConfigured()) {
    await supabaseRestRequest(`/profiles?id=eq.${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      useServiceRole: true,
      body: { email_verified: true },
    });
  }

  const destination = safeNext || '/';

  const res = NextResponse.redirect(new URL(destination, origin), 303);
  attachAuthCookies(res);
  setSessionCookies(res, session, true, { secure });
  res.cookies.set(OAUTH_NEXT_COOKIE, '', { path: '/', maxAge: 0, sameSite: 'lax', secure });
  return applyNoStore(res);
}
