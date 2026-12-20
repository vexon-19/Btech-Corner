'use client';

import React, { useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { createBrowserSupabaseClient, setOAuthNextCookie } from '@/lib/supabase/client';
import type { EnabledOAuthProviders, OAuthProvider } from '@/lib/supabase/oauth';
import { cn } from '@/lib/utils';

interface SocialAuthButtonsProps {
  mode: 'login' | 'register';
  nextPath?: string;
  enabledProviders: EnabledOAuthProviders;
  disabled?: boolean;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.08.73-2.47 1.16-4.23 1.16-3.25 0-6.01-2.19-6.99-5.14H1.01v3.14C3.05 21.18 7.21 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.01 14.01c-.25-.73-.39-1.51-.39-2.31s.14-1.58.39-2.31V6.25H1.01C.37 7.53 0 8.97 0 11.7s.37 4.17 1.01 5.45l4-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.5-3.5C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.82 1.01 6.85l4 3.14c.98-2.95 3.74-5.24 6.99-5.24z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
    </svg>
  );
}

const PROVIDERS: {
  id: OAuthProvider;
  label: string;
  Icon: typeof GoogleIcon;
}[] = [
  { id: 'google', label: 'Google', Icon: GoogleIcon },
  { id: 'github', label: 'GitHub', Icon: GitHubIcon },
];

export function SocialAuthButtons({
  mode,
  nextPath,
  enabledProviders,
  disabled = false,
}: SocialAuthButtonsProps) {
  const [activeProvider, setActiveProvider] = useState<OAuthProvider | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(null);

  const handleOAuthClick = async (provider: OAuthProvider) => {
    if (disabled || activeProvider) return;
    setActiveProvider(provider);
    setOauthError(null);

    try {
      setOAuthNextCookie(nextPath);

      const supabase = createBrowserSupabaseClient();
      const redirectTo = `${window.location.origin}/auth/callback`;

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          ...(provider === 'google'
            ? {
                queryParams: {
                  prompt: 'select_account',
                },
              }
            : {}),
        },
      });

      if (error) {
        if (process.env.NODE_ENV === 'development') {
          console.error('[BTech Corner OAuth]', {
            provider,
            redirectTo,
            status: error.status,
            code: error.code,
            message: error.message,
          });
        }
        setOauthError(
          process.env.NODE_ENV === 'development'
            ? `Supabase ${provider} OAuth error: ${error.message}`
            : `Unable to start ${provider === 'google' ? 'Google' : 'GitHub'} sign-in. Please verify provider setup.`,
        );
        setActiveProvider(null);
        return;
      }

      if (!data?.url) {
        setOauthError('Supabase did not return an OAuth redirect URL.');
        setActiveProvider(null);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected OAuth initialization error.';
      if (process.env.NODE_ENV === 'development') {
        console.error('[BTech Corner OAuth Exception]', err);
      }
      setOauthError(
        process.env.NODE_ENV === 'development'
          ? message
          : 'Unable to initialize social sign-in. Please try again.',
      );
      setActiveProvider(null);
    }
  };

  const disabledList = enabledProviders.checked
    ? PROVIDERS.filter((p) => !enabledProviders[p.id]).map((p) => p.label)
    : [];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {PROVIDERS.map(({ id, label, Icon }) => {
          const isBusy = activeProvider === id;
          const isProviderConfigured = !enabledProviders.checked || enabledProviders[id];

          return (
            <button
              key={id}
              type="button"
              disabled={disabled || Boolean(activeProvider)}
              onClick={() => handleOAuthClick(id)}
              title={
                isProviderConfigured
                  ? `${mode === 'login' ? 'Sign in' : 'Sign up'} with ${label}`
                  : `${label} OAuth is not enabled in Supabase Authentication → Providers`
              }
              className={cn(
                'inline-flex h-11 items-center justify-center gap-2.5 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-semibold text-[var(--text-primary)] shadow-[0_6px_18px_-10px_rgba(16,27,53,0.12)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)] hover:bg-[var(--glass-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60',
              )}
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
              ) : (
                <Icon />
              )}
              <span>{isBusy ? 'Connecting...' : label}</span>
            </button>
          );
        })}
      </div>

      {oauthError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-red-500/35 bg-red-500/10 p-3 text-xs leading-relaxed text-red-700 backdrop-blur-md dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{oauthError}</span>
        </div>
      )}

      {disabledList.length > 0 && (
        <p className="font-mono text-[10px] leading-relaxed text-[var(--text-muted)]">
          Not yet enabled in Supabase Auth → Providers: {disabledList.join(', ')}.
        </p>
      )}
    </div>
  );
}
