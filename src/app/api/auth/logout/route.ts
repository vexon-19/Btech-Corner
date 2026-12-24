import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSupabaseConfig } from '@/lib/supabase/config';
import {
  ACCESS_TOKEN_COOKIE,
  AUTH_NO_STORE_HEADERS,
  clearSessionCookies,
  shouldUseSecureCookie,
} from '@/lib/supabase/cookies';
import { supabaseAuthRequest } from '@/lib/supabase/rest';

const SUPABASE_AUTH_COOKIE_RE = /^sb-[a-z0-9-]+-auth-token(?:\.\d+)?$/i;

export async function POST(request: Request) {
  let scope: 'local' | 'global' = 'local';
  try {
    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = (await request.json()) as { scope?: unknown };
      if (body?.scope === 'global') {
        scope = 'global';
      }
    }
  } catch {
    // Default strictly to local scope so logout only ends the active browser session
    scope = 'local';
  }

  const cookieStore = await cookies();
  const ssrCookiesToDelete: { name: string; value: string; options: CookieOptions }[] = [];

  const cfg = getSupabaseConfig();
  if (cfg) {
    const supabase = createServerClient(cfg.url, cfg.anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          ssrCookiesToDelete.push(...cookiesToSet);
        },
      },
    });

    const {
      data: { session: ssrSession },
    } = await supabase.auth.getSession();
    const ssrAccessToken = ssrSession?.access_token ?? null;

    await supabase.auth.signOut({ scope });

    // Only call /logout directly when bc_access_token represents a separate session
    // not managed by @supabase/ssr cookies (e.g., hash-fragment /auth/confirm flow).
    const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
    if (accessToken && accessToken !== ssrAccessToken) {
      await supabaseAuthRequest(`/logout?scope=${scope}`, {
        method: 'POST',
        accessToken,
      });
    }
  }

  const secure = shouldUseSecureCookie(request);
  const response = NextResponse.json(
    { success: true, scope },
    { headers: AUTH_NO_STORE_HEADERS },
  );
  ssrCookiesToDelete.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, { ...options, secure });
  });
  for (const existing of cookieStore.getAll()) {
    if (SUPABASE_AUTH_COOKIE_RE.test(existing.name)) {
      response.cookies.set(existing.name, '', { path: '/', maxAge: 0, sameSite: 'lax', secure });
    }
  }
  clearSessionCookies(response, { secure });
  return response;
}
