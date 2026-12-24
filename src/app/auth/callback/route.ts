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

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const origin = getRequestOrigin(request);
  const secure = shouldUseSecureCookie(request);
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
    if (process.env.NODE_ENV === 'development') {
      console.error('[BTech Corner /auth/callback Provider Error]', {
        error: reqUrl.searchParams.get('error'),
        error_description: reqUrl.searchParams.get('error_description'),
      });
    }
    const loginErr = new URL('/login', origin);
    loginErr.searchParams.set('oauth_error', errorDesc);
    return applyNoStore(NextResponse.redirect(loginErr));
  }

  const cfg = getSupabaseConfig();
  if (!cfg) {
    const loginErr = new URL('/login', origin);
    loginErr.searchParams.set('oauth_error', 'Supabase environment variables are not configured.');
    return applyNoStore(NextResponse.redirect(loginErr));
  }

  if (!code) {
    // Hash-fragment / non-PKCE fallback
    return applyNoStore(NextResponse.redirect(new URL('/auth/confirm', origin)));
  }

  const cookieStore = await cookies();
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
    if (process.env.NODE_ENV === 'development') {
      console.error('[BTech Corner /auth/callback exchangeCodeForSession Error]', {
        message: error?.message,
        status: error?.status,
        code: error?.code,
        origin,
      });
    }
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

  const profileRes = await supabaseRestRequest<CallbackProfileRow[]>(
    `/profiles?id=eq.${encodeURIComponent(userId)}&select=id,role,is_suspended,email_verified`,
    { accessToken: session.access_token },
  );

  if (profileRes.error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[BTech Corner /auth/callback Profile Query Error]', profileRes.error);
    }
    const loginErr = new URL('/login', origin);
    loginErr.searchParams.set(
      'oauth_error',
      process.env.NODE_ENV === 'development'
        ? `Authenticated via OAuth, but database profile lookup failed: ${profileRes.error}`
        : 'Account authenticated, but academic profile lookup failed. Ensure database migrations are applied.',
    );
    const errRes = NextResponse.redirect(loginErr, 303);
    attachAuthCookies(errRes);
    setSessionCookies(errRes, session, true, { secure });
    errRes.cookies.set(OAUTH_NEXT_COOKIE, '', { path: '/', maxAge: 0, sameSite: 'lax', secure });
    return applyNoStore(errRes);
  }

  const profile = profileRes.data?.[0];

  const rawSavedNext =
    reqUrl.searchParams.get('next') || cookieStore.get(OAUTH_NEXT_COOKIE)?.value;
  const safeNext = sanitizeInternalRedirectPath(rawSavedNext, '');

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
