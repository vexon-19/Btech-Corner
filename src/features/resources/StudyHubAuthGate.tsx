import React from 'react';
import { BookOpenCheck, FileCheck2, Lock, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';
import { PopIn } from '@/components/ui/MotionPrimitives';

interface StudyHubAuthGateProps {
  nextPath?: string;
  compact?: boolean;
  description?: string;
}

function sanitizeNextPath(raw?: string): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/resources';
  }
  return raw;
}

export function StudyHubAuthGate({
  nextPath = '/resources',
  compact = false,
  description = 'Sign in to explore engineering study materials, notes, previous-year papers and resources shared by students across India.',
}: StudyHubAuthGateProps) {
  const safeNext = sanitizeNextPath(nextPath);
  const loginHref = `/login?next=${encodeURIComponent(safeNext)}`;

  if (compact) {
    return (
      <PopIn className="liquid-card grid grid-cols-1 overflow-hidden lg:grid-cols-12">
        <div className="p-8 sm:p-10 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1.5 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--accent)]">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Members-Only Study Hub</span>
          </div>
          <h3 className="mt-5 font-serif text-2xl font-medium text-[var(--text-primary)] sm:text-3xl">
            Your Study Hub Awaits
          </h3>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {description}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <LiquidLinkButton href={loginHref} variant="primary" size="md" className="rounded-full">
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign In</span>
            </LiquidLinkButton>
            <LiquidLinkButton href="/register" variant="secondary" size="md" className="rounded-full">
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create Account</span>
            </LiquidLinkButton>
          </div>
        </div>

        <div className="flex flex-col justify-between border-t border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-8 lg:col-span-5 lg:border-t-0 lg:border-l">
          <div>
            <p className="font-mono text-[11px] font-semibold tracking-[0.16em] uppercase text-[var(--text-secondary)]">
              Protected Academic Access
            </p>
            <ul className="mt-4 space-y-3.5 text-sm text-[var(--text-primary)]">
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />
                <span>My College Resources auto-selected for your campus.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />
                <span>All-India moderated notes, PYQs, practicals, and lab records.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />
                <span>Server-verified downloads, previews, and uploader privacy controls.</span>
              </li>
            </ul>
          </div>
          <div className="mt-6 flex items-center gap-2 border-t border-[var(--border-default)] pt-4 text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <span>Sign in required for listings, previews, and file downloads.</span>
          </div>
        </div>
      </PopIn>
    );
  }

  return (
    <section className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-16 lg:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-16 h-96 w-96 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
        <div className="absolute right-0 bottom-0 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-75" />
      </div>

      <div className="relative mx-auto max-w-[1040px] px-5 sm:px-8">
        <PopIn immediate className="liquid-card overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="flex flex-col justify-center p-8 sm:p-12 lg:col-span-7">
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1.5 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Study Hub · Sign In Required</span>
              </div>

              <h1 className="mt-5 font-serif text-4xl leading-[1.12] font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl">
                Your Study Hub Awaits
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                {description}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <LiquidLinkButton href={loginHref} variant="primary" size="lg" className="rounded-full">
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>Sign In</span>
                </LiquidLinkButton>
                <LiquidLinkButton href="/register" variant="secondary" size="lg" className="rounded-full">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Account</span>
                </LiquidLinkButton>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-6 border-t border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-8 sm:p-10 lg:col-span-5 lg:border-t-0 lg:border-l">
              <div className="space-y-4">
                <p className="font-mono text-[11px] font-semibold tracking-[0.16em] uppercase text-[var(--text-secondary)]">
                  Unlocked After Sign In
                </p>

                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                    <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      College &amp; All-India Feeds
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Starts on My College Resources with instant switching to All Resources.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                    <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      Moderated Notes &amp; PYQs
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Filter by branch, semester, subject, format, and academic session.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      Protected File Access
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Previews, bookmarks, votes, uploads, and downloads require a verified session.
                    </p>
                  </div>
                </div>
              </div>

              <p className="border-t border-[var(--border-default)] pt-4 font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--text-muted)]">
                Private storage &amp; server-side RLS enforced
              </p>
            </div>
          </div>
        </PopIn>
      </div>
    </section>
  );
}
