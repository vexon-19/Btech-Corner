import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { ACCESS_TOKEN_COOKIE, clearSessionCookies } from '@/lib/supabase/cookies';
import { supabaseAuthRequest } from '@/lib/supabase/rest';

export async function POST() {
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
    await supabase.auth.signOut();

    const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
    if (accessToken) {
      await supabaseAuthRequest('/logout', {
        method: 'POST',
        accessToken,
      });
    }
  }

  const response = NextResponse.json({ success: true });
  ssrCookiesToDelete.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, options);
  });
  clearSessionCookies(response);
  return response;
}
