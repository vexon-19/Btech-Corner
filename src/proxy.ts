import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSupabaseConfig } from '@/lib/supabase/config';
import {
  ACCESS_TOKEN_COOKIE,
  AUTH_NO_STORE_HEADERS,
  REFRESH_TOKEN_COOKIE,
  REMEMBER_COOKIE,
  buildSyncedSsrCookies,
  clearAllAuthCookies,
  extractSsrTokensFromCookies,
  hasAnyAuthCookie,
  isJwtTokenExpired,
  resolveFromCookiesDetailed,
  setSessionCookies,
  shouldUseSecureCookie,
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

function applyNoStore(res: NextResponse): NextResponse {
  res.headers.set('Cache-Control', AUTH_NO_STORE_HEADERS['Cache-Control']);
  res.headers.set('Pragma', AUTH_NO_STORE_HEADERS.Pragma);
  res.headers.set('Vary', AUTH_NO_STORE_HEADERS.Vary);
  return res;
}

const CANONICAL_PRODUCTION_ORIGIN = 'https://btech-corner.vercel.app';
const LEGACY_TEAM_ALIAS_HOSTS = new Set([
  'btech-corner-shivanshusoni67-devs-projects.vercel.app',
]);

function hasOAuthCallbackParams(searchParams: URLSearchParams): boolean {
  if (searchParams.has('code')) return true;
  if (searchParams.has('error') && searchParams.has('error_description')) return true;
  return false;
}

export async function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const incomingHost = (
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    request.headers.get('host')?.split(':')[0]?.trim() ||
    request.nextUrl.hostname
  )
    .toLowerCase()
    .replace(/:\d+$/, '');

  // If Supabase falls back to SITE_URL root (/) with an OAuth ?code= or error params
  // (e.g., when a deployment alias is configured as Site URL or Redirect URLs lag behind),
  // forward straight to the canonical /auth/callback handler so PKCE exchange succeeds.
  if (pathname === '/' && hasOAuthCallbackParams(searchParams)) {
    const callbackTarget = LEGACY_TEAM_ALIAS_HOSTS.has(incomingHost)
      ? new URL(`/auth/callback${search}`, CANONICAL_PRODUCTION_ORIGIN)
      : new URL(`/auth/callback${search}`, request.url);
    return applyNoStore(NextResponse.redirect(callbackTarget, 307));
  }

  // Consolidate legacy Vercel team-alias visits onto the single canonical production origin
  // so OAuth redirects, cookies, and installed Android PWAs never split across hostnames.
  if (
    LEGACY_TEAM_ALIAS_HOSTS.has(incomingHost) &&
    pathname !== '/auth/callback' &&
    !pathname.startsWith('/auth/callback/')
  ) {
    const canonicalUrl = new URL(`${pathname}${search}`, CANONICAL_PRODUCTION_ORIGIN);
    return NextResponse.redirect(canonicalUrl, 308);
  }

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

  const allCookies = request.cookies.getAll().map((c) => ({ name: c.name, value: c.value }));
  const hasAuth = hasAnyAuthCookie(allCookies);

  // Fast path: anonymous visitors incur zero Supabase calls on public routes.
  if (!hasAuth) {
    if (!isProtected) {
      return NextResponse.next();
    }
    return applyNoStore(NextResponse.redirect(buildLoginRedirect(request, pathname, search)));
  }

  const cfg = getSupabaseConfig();
  if (!cfg) {
    if (!isProtected) {
      return NextResponse.next();
    }
    return applyNoStore(NextResponse.redirect(buildLoginRedirect(request, pathname, search)));
  }

  const rememberMe = request.cookies.get(REMEMBER_COOKIE)?.value !== '0';
  const secure = shouldUseSecureCookie(request);
  const bcAccess = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const ssrTokens = extractSsrTokensFromCookies(allCookies);
  const bcValid = Boolean(bcAccess && !isJwtTokenExpired(bcAccess, 30));
  const ssrValid = Boolean(
    ssrTokens?.accessToken && !isJwtTokenExpired(ssrTokens.accessToken, 30),
  );

  // Fast path on public routes: if an unexpired access token is already present,
  // avoid a network round trip on every navigation (just keep response private/no-store).
  if (!isProtected && (bcValid || ssrValid)) {
    if (!bcValid && ssrValid && ssrTokens?.accessToken && ssrTokens?.refreshToken) {
      request.cookies.set(ACCESS_TOKEN_COOKIE, ssrTokens.accessToken);
      request.cookies.set(REFRESH_TOKEN_COOKIE, ssrTokens.refreshToken);
      request.cookies.set(REMEMBER_COOKIE, rememberMe ? '1' : '0');
      const syncRes = NextResponse.next({ request: { headers: request.headers } });
      setSessionCookies(
        syncRes,
        {
          access_token: ssrTokens.accessToken,
          refresh_token: ssrTokens.refreshToken,
        },
        rememberMe,
        { secure },
      );
      return applyNoStore(syncRes);
    }
    return applyNoStore(NextResponse.next());
  }

  // Protected route OR expired/missing access token with a refresh cookie present:
  // use single-flight resolution so concurrent page/API requests never collide on rotation.
  const resolution = await resolveFromCookiesDetailed(allCookies, 30);

  if (resolution.status === 'authenticated') {
    const { refreshedSession, accessToken } = resolution.result;

    if (refreshedSession) {
      const syncedSsrCookies = await buildSyncedSsrCookies(
        allCookies,
        refreshedSession,
        rememberMe,
        secure,
      );

      for (const c of syncedSsrCookies) {
        request.cookies.set(c.name, c.value);
      }
      request.cookies.set(ACCESS_TOKEN_COOKIE, refreshedSession.access_token);
      request.cookies.set(REFRESH_TOKEN_COOKIE, refreshedSession.refresh_token);
      request.cookies.set(REMEMBER_COOKIE, rememberMe ? '1' : '0');

      const response = NextResponse.next({
        request: {
          headers: request.headers,
        },
      });

      for (const c of syncedSsrCookies) {
        response.cookies.set(c.name, c.value, c.options);
      }
      setSessionCookies(response, refreshedSession, rememberMe, { secure });
      return applyNoStore(response);
    }

    if (bcAccess !== accessToken && ssrTokens?.refreshToken) {
      request.cookies.set(ACCESS_TOKEN_COOKIE, accessToken);
      request.cookies.set(REFRESH_TOKEN_COOKIE, ssrTokens.refreshToken);
      request.cookies.set(REMEMBER_COOKIE, rememberMe ? '1' : '0');

      const response = NextResponse.next({
        request: {
          headers: request.headers,
        },
      });
      setSessionCookies(
        response,
        { access_token: accessToken, refresh_token: ssrTokens.refreshToken },
        rememberMe,
        { secure },
      );
      return applyNoStore(response);
    }

    return applyNoStore(NextResponse.next());
  }

  // Preserve cookies on transient Supabase timeouts/5xx so users are never falsely logged out.
  if (resolution.status === 'transient_error') {
    return applyNoStore(NextResponse.next());
  }

  // Definitive invalid/revoked/expired credentials with no valid refresh token.
  if (isProtected) {
    const redirectRes = NextResponse.redirect(buildLoginRedirect(request, pathname, search));
    clearAllAuthCookies(redirectRes, allCookies, { secure });
    return applyNoStore(redirectRes);
  }

  const publicRes = NextResponse.next();
  clearAllAuthCookies(publicRes, allCookies, { secure });
  return applyNoStore(publicRes);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|manifest\\.webmanifest|sw\\.js|offline|pdfjs/|api/|auth/callback|auth/confirm|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|mjs|map|woff2?|txt|xml|json)$).*)',
  ],
};
