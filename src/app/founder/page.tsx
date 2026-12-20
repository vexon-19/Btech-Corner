import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { ArrowUpRight } from 'lucide-react';
import { getFounderSocialLinks, SITE_CONFIG } from '@/config/site';
import { FadeUp, PopIn, RevealText } from '@/components/ui/MotionPrimitives';
import { FounderPortrait } from '@/features/founder/FounderPortrait';
import { FounderSocialButtons } from '@/features/founder/FounderSocialButtons';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Founder — Shivanshu Soni',
  description:
    'Meet Shivanshu Soni, founder of BTech Corner and B.Tech CSE (Cybersecurity) student at IPS Academy, Institute of Engineering & Science, Indore.',
};

export default function FounderPage() {
  const founderImageAbsolutePath = path.join(
    process.cwd(),
    'public',
    'images',
    'founder-shivanshu.webp',
  );
  const hasPortrait = fs.existsSync(founderImageAbsolutePath);
  const socialLinks = getFounderSocialLinks();

  return (
    <div>
      {/* Founder Intro & Portrait */}
      <section className="relative overflow-hidden border-b border-[var(--glass-stroke)] py-16 lg:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-24 -left-16 h-96 w-96 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
          <div className="absolute top-1/3 right-0 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-75" />
        </div>

        <div className="relative mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
          <FadeUp className="mb-10 border-b border-[var(--glass-stroke)] pb-5">
            <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
              Founder Profile · {SITE_CONFIG.institution.shortName}
            </span>
          </FadeUp>

          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-16">
            {/* Portrait Column */}
            <PopIn immediate scale={0.96} className="lg:col-span-5">
              <FounderPortrait hasImageFile={hasPortrait} />
            </PopIn>

            {/* Exact Introduction Column */}
            <div className="lg:col-span-7">
              <RevealText
                as="h1"
                immediate
                className="font-serif text-4xl leading-[1.1] font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-6xl"
              >
                {SITE_CONFIG.founder.name}
              </RevealText>
              <FadeUp immediate delay={0.08}>
                <p className="mt-3 font-mono text-xs tracking-[0.18em] uppercase text-[var(--accent)]">
                  {SITE_CONFIG.founder.role} · {SITE_CONFIG.founder.course}
                </p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {SITE_CONFIG.founder.institution}
                </p>
              </FadeUp>

              <FadeUp immediate delay={0.14} className="mt-8 space-y-5 border-t border-[var(--glass-stroke)] pt-8">
                {SITE_CONFIG.founder.introParagraphs.map((paragraph, index) => (
                  <p
                    key={paragraph}
                    className={
                      index === 0
                        ? 'font-serif text-xl leading-relaxed text-[var(--text-primary)] sm:text-2xl'
                        : 'text-base leading-relaxed text-[var(--text-secondary)]'
                    }
                  >
                    {paragraph}
                  </p>
                ))}
              </FadeUp>

              {/* Liquid Glass Social Links */}
              <FadeUp immediate delay={0.2} className="liquid-panel-strong mt-10 p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[11px] font-semibold tracking-[0.16em] uppercase text-[var(--text-primary)]">
                    Connect With Shivanshu
                  </p>
                  <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--accent)]">
                    Social Profiles
                  </span>
                </div>

                <FounderSocialButtons links={socialLinks} />
              </FadeUp>
            </div>
          </div>
        </div>
      </section>

      {/* Vision, Why I Started, Future */}
      <section className="relative border-b border-[var(--glass-stroke)] py-20 lg:py-28">
        <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <FadeUp className="liquid-card liquid-card-hover p-8 sm:p-9">
              <span className="inline-flex rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-[var(--accent)]">
                01 / My Vision
              </span>
              <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
                One disciplined space for every engineering semester.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                My vision for BTech Corner is to turn student collaboration from scattered informal
                favors into a reliable, respected academic infrastructure—where every branch has its
                own structured home for notes, practicals, peer mentorship, and focused revision.
              </p>
            </FadeUp>

            <FadeUp delay={0.1} className="liquid-card liquid-card-hover p-8 sm:p-9">
              <span className="inline-flex rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-[var(--accent)]">
                02 / Why I Started BTech Corner
              </span>
              <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
                Solving a daily friction I saw firsthand.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                As a B.Tech CSE (Cybersecurity) student at IPS Academy, Indore, I saw classmates
                constantly asking across multiple groups for basic subject notes, previous papers,
                and practical manuals. Building BTech Corner became my way of fixing that workflow
                thoughtfully from the ground up.
              </p>
            </FadeUp>

            <FadeUp delay={0.2} className="liquid-card liquid-card-hover p-8 sm:p-9">
              <span className="inline-flex rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-[var(--accent)]">
                03 / The Future of BTech Corner
              </span>
              <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
                Built cleanly, phase by phase.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                Launching first with branch-scoped resource libraries, verified contributor
                profiles, and dedicated AI study support—before gradually expanding across more
                branches and institutions with strict privacy and moderation standards.
              </p>
            </FadeUp>
          </div>

          <FadeUp
            delay={0.16}
            className="liquid-panel-strong relative mt-12 flex flex-wrap items-center justify-between gap-4 overflow-hidden p-8"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full bg-[var(--ambient-sky)] blur-3xl"
            />
            <div className="relative">
              <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--accent)]">
                {SITE_CONFIG.tagline}
              </p>
              <p className="mt-1.5 font-serif text-2xl font-medium text-[var(--text-primary)]">
                Want to collaborate or contribute early resources?
              </p>
            </div>
            <div className="relative flex flex-wrap gap-3">
              <LiquidLinkButton href="/contact" variant="secondary" size="md" className="rounded-full">
                Contact Platform
              </LiquidLinkButton>
              <LiquidLinkButton href="/register" variant="pill" size="md">
                <span>Join BTech Corner</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </LiquidLinkButton>
            </div>
          </FadeUp>
        </div>
      </section>
    </div>
  );
}
