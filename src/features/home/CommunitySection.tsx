import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { FadeUp, RevealText } from '@/components/ui/MotionPrimitives';
import { BranchContextShowcase } from '@/components/visuals/BranchContextShowcase';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';

export function CommunitySection() {
  return (
    <section className="relative border-b border-[var(--glass-stroke)] py-20 lg:py-28">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <div className="mb-12 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <FadeUp>
              <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
                Branch-Wise Student Community
              </span>
              <RevealText
                as="h2"
                className="mt-4 font-serif text-3xl leading-[1.15] font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl"
              >
                Your branch, your semester, your peers—automatically scoped.
              </RevealText>
            </FadeUp>
          </div>
          <div className="flex flex-col items-start gap-4 lg:col-span-5 lg:items-end">
            <FadeUp delay={0.1}>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] lg:text-right">
                Server-enforced branch context ensures students discover relevant classmates,
                practical files, and subject threads without manual switching or spoofing.
              </p>
              <div className="mt-4 lg:flex lg:justify-end">
                <LiquidLinkButton
                  href="/community"
                  variant="secondary"
                  size="sm"
                  className="rounded-full"
                >
                  <span>Preview Branch Community</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </LiquidLinkButton>
              </div>
            </FadeUp>
          </div>
        </div>

        <FadeUp delay={0.14}>
          <BranchContextShowcase />
        </FadeUp>
      </div>
    </section>
  );
}
