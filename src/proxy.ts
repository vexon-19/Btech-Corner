import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSupabaseConfig } from '@/lib/supabase/config';
import {
  ACCESS_TOKEN_COOKIE,
  AUTH_NO_STORE_HEADERS,
  REFRESH_TOKEN_COOKIE,
  REMEMBER_COOKIE,
  resolveVerifiedToken,
  setSessionCookies,
} from '@/lib/supabase/cookies';

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/notifications',
  '/moderator',
  '/admin',
  '/rep',
  '/onboarding',
];

function buildLoginRedirect(request: NextRequest, pathname: string, search: string) {
  const isAdminRoute = pathname.startsWith('/admin');
  const loginTarget = isAdminRoute ? '/admin/login' : '/login';
  const loginUrl = new URL(loginTarget, request.url);
  const fullDest = `${pathname}${search}`;
  loginUrl.searchParams.set('next', fullDest);
  if (!isAdminRoute) {
    loginUrl.searchParams.set('reason', 'auth_required');
  }
  return loginUrl;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const atMatch = pathname.match(/^\/@([a-zA-Z0-9_-]{2,32})\/?$/);
  if (atMatch) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = `/u/${encodeURIComponent(atMatch[1].toLowerCase())}`;
    return NextResponse.rewrite(rewriteUrl);
  }

  if (pathname === '/admin/login' || pathname.startsWith('/admin/login/')) {
    return NextResponse.next();
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  const cfg = getSupabaseConfig();
  if (!cfg) {
    return NextResponse.redirect(buildLoginRedirect(request, pathname, search));
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({
          request: {
            headers: request.headers,
          },
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user: ssrUser },
  } = await supabase.auth.getUser();

  const rememberMe = request.cookies.get(REMEMBER_COOKIE)?.value !== '0';

  const applyNoStore = (res: NextResponse) => {
    res.headers.set('Cache-Control', AUTH_NO_STORE_HEADERS['Cache-Control']);
    res.headers.set('Pragma', AUTH_NO_STORE_HEADERS.Pragma);
    res.headers.set('Vary', AUTH_NO_STORE_HEADERS.Vary);
    return res;
  };

  if (ssrUser?.id) {
    const {
      data: { session: ssrSession },
    } = await supabase.auth.getSession();

    if (
      ssrSession?.access_token &&
      ssrSession?.refresh_token &&
      request.cookies.get(ACCESS_TOKEN_COOKIE)?.value !== ssrSession.access_token
    ) {
      setSessionCookies(response, ssrSession, rememberMe);
    }

    return applyNoStore(response);
  }

  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;

  if (accessToken || refreshToken) {
    const verified = await resolveVerifiedToken(accessToken, refreshToken);
    if (verified) {
      if (verified.refreshedSession) {
        setSessionCookies(response, verified.refreshedSession, rememberMe);
      }
      return applyNoStore(response);
    }
  }

  const redirectRes = NextResponse.redirect(buildLoginRedirect(request, pathname, search));
  redirectRes.cookies.delete(ACCESS_TOKEN_COOKIE);
  redirectRes.cookies.delete(REFRESH_TOKEN_COOKIE);
  return applyNoStore(redirectRes);
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/notifications/:path*',
    '/moderator/:path*',
    '/admin/:path*',
    '/rep/:path*',
    '/onboarding',
    '/@:handle*',
  ],
};
