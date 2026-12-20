import React from 'react';
import Image from 'next/image';
import { Camera } from 'lucide-react';
import { SITE_CONFIG } from '@/config/site';

interface FounderPortraitProps {
  hasImageFile: boolean;
}

export function FounderPortrait({ hasImageFile }: FounderPortraitProps) {
  return (
    <div className="liquid-card liquid-card-hover group border-[var(--glass-stroke-accent)] p-4 shadow-[var(--glass-highlight),0_0_36px_-12px_var(--accent-glow)]">
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border border-[var(--glass-stroke-accent)] bg-[var(--glass-surface-subtle)] shadow-[0_0_24px_-8px_var(--accent-glow)]">
        {hasImageFile ? (
          <>
            <Image
              src={SITE_CONFIG.founder.expectedImagePath}
              alt="Shivanshu Soni – Founder of BTech Corner"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 440px"
              className="liquid-img-zoom object-cover object-[50%_40%]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/20"
            />
          </>
        ) : (
          <div className="flex h-full w-full flex-col justify-between p-6 editorial-grid-bg sm:p-8">
            <div className="flex items-center justify-between">
              <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--accent)]">
                Portrait Frame Slot
              </span>
              <Camera className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            </div>

            <div className="my-auto flex flex-col items-center text-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] font-serif text-3xl font-medium text-[var(--text-primary)] shadow-[var(--glass-shadow)]">
                {SITE_CONFIG.founder.initials}
              </div>
              <p className="mt-5 font-serif text-xl font-medium text-[var(--text-primary)]">
                {SITE_CONFIG.founder.name}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {SITE_CONFIG.founder.role}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3.5 text-left">
              <p className="font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--accent)]">
                Awaiting Founder Photograph
              </p>
              <p className="mt-1 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Add photograph at:{' '}
                <span className="font-semibold text-[var(--text-primary)]">
                  public/images/founder-shivanshu.webp
                </span>
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {SITE_CONFIG.founder.name}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {SITE_CONFIG.founder.role} · IPS Academy, Indore
          </p>
        </div>
        <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-medium tracking-[0.14em] uppercase text-[var(--accent)]">
          Founder
        </span>
      </div>
    </div>
  );
}
