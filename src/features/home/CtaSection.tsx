import React from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { SITE_CONFIG } from '@/config/site';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';
import { FadeUp, RevealText } from '@/components/ui/MotionPrimitives';

export function CtaSection() {
  return (
    <section className="relative py-20 lg:py-24">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <FadeUp className="liquid-card relative overflow-hidden p-8 sm:p-12 lg:p-16">
          {/* Luminous ambient gradient inside glass frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-sky-400/20 blur-3xl dark:bg-sky-500/16"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-violet-400/20 blur-3xl dark:bg-violet-500/16"
          />

          <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-[var(--accent)]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{SITE_CONFIG.tagline}</span>
              </span>

              <RevealText
                as="h2"
                className="mt-4 font-serif text-3xl leading-[1.12] font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl"
              >
                Ready for a calmer, smarter semester at {SITE_CONFIG.institution.shortName}?
              </RevealText>

              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                Join students sharing verified notes, previous year papers, and practical guides
                organized cleanly by college, branch, and semester.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
              <LiquidLinkButton
                href="/register"
                variant="primary"
                size="lg"
                className="group rounded-full"
              >
                <span>Join BTech Corner</span>
                <ArrowUpRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </LiquidLinkButton>

              <LiquidLinkButton
                href="/resources"
                variant="secondary"
                size="lg"
                className="rounded-full"
              >
                <span>Explore Library</span>
              </LiquidLinkButton>
            </div>
          </div>
        </FadeUp>
      </div>
    </section>
  );
}
