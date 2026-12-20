import React from 'react';
import { ArrowLeft, ArrowUpRight, Layers3 } from 'lucide-react';
import { FadeUp, RevealText } from '@/components/ui/MotionPrimitives';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';

interface PhasePreviewPageProps {
  phaseLabel: string;
  eyebrow: string;
  title: string;
  description: string;
  plannedCapabilities: string[];
  secondaryNote?: string;
}

export function PhasePreviewPage({
  phaseLabel,
  eyebrow,
  title,
  description,
  plannedCapabilities,
  secondaryNote,
}: PhasePreviewPageProps) {
  return (
    <section className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-20 lg:py-28">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/4 h-80 w-80 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
        <div className="absolute -bottom-24 right-1/4 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-75" />
      </div>

      <div className="relative mx-auto max-w-[1040px] px-5 sm:px-8">
        <FadeUp className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--glass-stroke)] pb-5">
          <span className="font-mono text-xs tracking-[0.2em] uppercase text-[var(--accent)]">
            {eyebrow}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[10px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
            <Layers3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{phaseLabel}</span>
          </span>
        </FadeUp>

        <RevealText
          as="h1"
          className="font-serif text-4xl leading-[1.12] font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl"
        >
          {title}
        </RevealText>

        <FadeUp delay={0.12}>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
            {description}
          </p>
        </FadeUp>

        <FadeUp delay={0.18} className="liquid-card mt-10 p-7 sm:p-9">
          <p className="font-mono text-[11px] font-semibold tracking-[0.18em] uppercase text-[var(--text-primary)]">
            Scheduled Module Architecture
          </p>
          <ul className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {plannedCapabilities.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-sm text-[var(--text-primary)]"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {secondaryNote && (
            <p className="mt-6 border-t border-[var(--glass-stroke)] pt-5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {secondaryNote}
            </p>
          )}
        </FadeUp>

        <FadeUp delay={0.24} className="mt-8 flex flex-wrap gap-3">
          <LiquidLinkButton href="/" variant="secondary" size="md" className="rounded-full">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Homepage</span>
          </LiquidLinkButton>
          <LiquidLinkButton href="/about" variant="pill" size="md">
            <span>Explore Platform Mission</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </LiquidLinkButton>
        </FadeUp>
      </div>
    </section>
  );
}
