'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sanitizeInternalRedirectPath } from '@/lib/safe-redirect';
import { OAUTH_NEXT_COOKIE } from '@/lib/supabase/oauth-constants';

let browserClient: SupabaseClient | null = null;

export function createBrowserSupabaseClient(): SupabaseClient {
  if (browserClient) {
    return browserClient;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables.',
    );
  }

  // Browser client is used strictly to initiate PKCE OAuth (`signInWithOAuth`).
  // Disable client-side auto-refresh and URL session detection so the server's
  // single-flight HttpOnly cookie refresh never races with browser token rotation.
  browserClient = createBrowserClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: true,
    },
  });
  return browserClient;
}

export function setOAuthNextCookie(nextPath?: string) {
  if (typeof document === 'undefined') return;
  const safeNext = sanitizeInternalRedirectPath(nextPath, '');
  const secureAttr = window.location.protocol === 'https:' ? '; secure' : '';
  if (!safeNext) {
    document.cookie = `${OAUTH_NEXT_COOKIE}=; path=/; max-age=0; samesite=lax${secureAttr}`;
    return;
  }
  document.cookie = `${OAUTH_NEXT_COOKIE}=${encodeURIComponent(safeNext)}; path=/; max-age=600; samesite=lax${secureAttr}`;
}
