import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { FadeUp, RevealText } from '@/components/ui/MotionPrimitives';
import { AIAssistantShowcase } from '@/components/visuals/AIAssistantShowcase';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';

const AI_CAPABILITIES = [
  'Explain complex engineering concepts in clear, exam-oriented language',
  'Summarize uploaded PDF notes and extract high-yield revision bullets',
  'Generate structured revision plans ahead of mid-sem and end-sem exams',
  'Create custom MCQs and explain step-by-step practice solutions',
];

export function AISection() {
  return (
    <section className="relative border-b border-[var(--glass-stroke)] py-20 lg:py-28">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Left Narrative */}
          <div className="lg:col-span-5">
            <FadeUp>
              <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
                AI Study Assistant
              </span>
              <RevealText
                as="h2"
                className="mt-4 font-serif text-3xl leading-[1.15] font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl"
              >
                Focused academic clarity, anchored to your real study materials.
              </RevealText>
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                Built as a dedicated engineering study companion—designed for backend server
                integration with strict API key protection and per-student usage limits.
              </p>

              <ul className="mt-7 space-y-3 border-t border-[var(--glass-stroke)] pt-6">
                {AI_CAPABILITIES.map((cap) => (
                  <li
                    key={cap}
                    className="flex items-start gap-3 text-sm leading-relaxed text-[var(--text-primary)]"
                  >
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>{cap}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8">
                <LiquidLinkButton href="/ai-assistant" variant="pill" size="md">
                  <span>Explore AI Architecture</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </LiquidLinkButton>
              </div>
            </FadeUp>
          </div>

          {/* Right Interactive Preview */}
          <FadeUp delay={0.14} className="lg:col-span-7">
            <AIAssistantShowcase />
          </FadeUp>
        </div>
      </div>
    </section>
  );
}
