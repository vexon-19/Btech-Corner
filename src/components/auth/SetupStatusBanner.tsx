import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface SetupStatusBannerProps {
  supabaseConfigured: boolean;
  adminConfigured?: boolean;
  requireAdmin?: boolean;
}

export function SetupStatusBanner({
  supabaseConfigured,
  adminConfigured = true,
  requireAdmin = false,
}: SetupStatusBannerProps) {
  const missingPublic = !supabaseConfigured;
  const missingAdmin = requireAdmin && !adminConfigured;

  if (!missingPublic && !missingAdmin) {
    return null;
  }

  return (
    <div
      role="status"
      className="mb-6 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 text-xs leading-relaxed text-[var(--text-primary)] backdrop-blur-md"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <div className="space-y-1.5">
          <p className="font-mono text-[11px] font-semibold tracking-[0.12em] uppercase text-[var(--accent)]">
            Supabase Environment Configuration Required
          </p>
          <p className="text-[var(--text-secondary)]">
            Live authentication and PostgreSQL persistence require configuring{' '}
            <code className="font-mono text-[var(--text-primary)]">NEXT_PUBLIC_SUPABASE_URL</code>,{' '}
            <code className="font-mono text-[var(--text-primary)]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>
            {requireAdmin ? (
              <>
                , and{' '}
                <code className="font-mono text-[var(--text-primary)]">
                  SUPABASE_SERVICE_ROLE_KEY
                </code>
              </>
            ) : null}{' '}
            in <code className="font-mono text-[var(--text-primary)]">.env.local</code> and running{' '}
            <code className="font-mono text-[var(--text-primary)]">
              supabase/migrations/0001_phase2_core_schema.sql
            </code>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
