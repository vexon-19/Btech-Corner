import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SITE_CONFIG } from '@/config/site';
import { FadeUp, RevealText } from '@/components/ui/MotionPrimitives';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';

export function AboutSection() {
  return (
    <section className="relative border-b border-[var(--glass-stroke)] py-20 lg:py-28">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Left Sticky Chapter Header */}
          <div className="lg:col-span-5 lg:sticky lg:top-28 lg:self-start">
            <FadeUp>
              <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
                About BTech Corner
              </span>
              <RevealText
                as="h2"
                className="mt-4 font-serif text-3xl leading-[1.15] font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl lg:text-5xl"
              >
                Replacing academic chaos with deliberate clarity.
              </RevealText>
              <p className="mt-5 text-sm leading-relaxed text-[var(--text-secondary)]">
                Initiated at {SITE_CONFIG.institution.name}, BTech Corner brings notes, practicals,
                and peer mentorship into one cohesive, branch-aware home.
              </p>
              <div className="mt-8">
                <LiquidLinkButton href="/about" variant="secondary" size="md" className="rounded-full">
                  <span>Read our full mission</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </LiquidLinkButton>
              </div>
            </FadeUp>
          </div>

          {/* Right Editorial Narrative */}
          <div className="space-y-7 lg:col-span-7">
            <FadeUp delay={0.08}>
              <div className="liquid-card p-7 sm:p-8">
                <div className="border-l-2 border-[var(--accent)] pl-5 sm:pl-6">
                  <p className="font-serif text-xl leading-relaxed text-[var(--text-primary)] sm:text-2xl">
                    Every semester, engineering students waste crucial hours hunting down buried chat
                    attachments, broken cloud links, and unlabeled lecture files right before exams.
                  </p>
                </div>
              </div>
            </FadeUp>

            <FadeUp delay={0.14} className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="liquid-card liquid-card-hover p-7">
                <span className="inline-flex rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1 font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--text-muted)]">
                  The Fragmentation Problem
                </span>
                <h3 className="mt-4 font-sans text-lg font-semibold text-[var(--text-primary)]">
                  Scattered PDFs lose context fast
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Study material passed through dozens of groups quickly loses branch, semester,
                  unit, and author context—forcing each new batch to start from scratch.
                </p>
              </div>

              <div className="liquid-card liquid-card-hover p-7">
                <span className="inline-flex rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--accent)]">
                  The Collaborative Standard
                </span>
                <h3 className="mt-4 font-sans text-lg font-semibold text-[var(--text-primary)]">
                  Knowledge grows when structured
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  When students contribute into a moderated, branch-indexed library with real
                  attribution, every batch builds upon verified work rather than reinventing it.
                </p>
              </div>
            </FadeUp>

            <FadeUp
              delay={0.2}
              className="liquid-glass-strong relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl p-8 sm:flex-row sm:items-center"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-[var(--ambient-sky)] blur-3xl"
              />
              <div className="relative">
                <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[var(--accent)]">
                  Origin Story
                </p>
                <p className="mt-1.5 font-serif text-xl font-medium text-[var(--text-primary)]">
                  Conceived by {SITE_CONFIG.founder.name} ({SITE_CONFIG.founder.course})
                </p>
              </div>
              <LiquidLinkButton
                href="/founder"
                variant="pill"
                size="md"
                className="relative shrink-0"
              >
                <span>Meet the Founder</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </LiquidLinkButton>
            </FadeUp>
          </div>
        </div>
      </div>
    </section>
  );
}
