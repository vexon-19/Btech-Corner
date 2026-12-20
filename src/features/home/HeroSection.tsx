import React from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpenCheck,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { SITE_CONFIG } from '@/config/site';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';
import {
  FadeUp,
  PopBadge,
  RevealText,
  StaggerContainer,
  StaggerItem,
} from '@/components/ui/MotionPrimitives';
import { HeroBrandTypography } from '@/features/home/HeroBrandTypography';

const MARQUEE_ITEMS = [
  "INDIA'S ENGINEERING STUDENT COMMUNITY",
  'ONE PLATFORM. MULTIPLE COLLEGES.',
  'MY COLLEGE & INDIA FEEDS',
  'CROSS-COLLEGE PROJECT TEAMS',
  'STUDY HUB & PYQS',
  'HACKATHONS & INTERNSHIPS',
  'SHREE AI STUDY ASSISTANT',
];

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-[var(--glass-stroke)] pt-5 pb-10 sm:pt-8 lg:pt-10">
      <div className="relative mx-auto max-w-[1380px] px-4 pt-2 pb-10 sm:px-8 sm:pb-14 lg:px-12 lg:pb-20">
        {/* Top Tagline Pill */}
        <FadeUp immediate className="mb-4 flex justify-start sm:justify-end lg:mb-2">
          <PopBadge
            delay={0.1}
            className="max-w-full gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-center font-mono text-[10px] font-semibold tracking-[0.1em] uppercase text-[var(--accent)] backdrop-blur-md sm:gap-2 sm:px-4 sm:text-[11px] sm:tracking-[0.18em]"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{SITE_CONFIG.tagline}</span>
          </PopBadge>
        </FadeUp>

        {/* Main Hero Grid */}
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Typography + Liquid Glass CTAs */}
          <div className="min-w-0 lg:col-span-7">
            <RevealText
              as="h1"
              immediate
              className="font-sans text-[clamp(2rem,8.5vw,4.75rem)] leading-[1.05] font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[clamp(2.5rem,5.5vw,4.75rem)] sm:leading-[1.03]"
            >
              Your Campus.{' '}
              <span className="font-serif font-medium italic text-[var(--accent)]">
                Your Community.
              </span>
              <br />
              Your Corner.
            </RevealText>

            <FadeUp immediate delay={0.1} className="mt-6 max-w-xl">
              <p className="text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
                India’s Engineering Student Community — One platform, multiple colleges, endless
                opportunities. Connect across campuses, build teams, explore events, and accelerate
                your engineering journey.
              </p>
            </FadeUp>

            <FadeUp
              immediate
              delay={0.16}
              className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5"
            >
              <LiquidLinkButton
                href="/resources"
                variant="primary"
                size="lg"
                className="group w-full justify-center rounded-full px-7 sm:w-auto"
              >
                <span>Explore Resources</span>
                <ArrowUpRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </LiquidLinkButton>

              <LiquidLinkButton
                href="/register"
                variant="secondary"
                size="lg"
                className="group w-full justify-center rounded-full px-7 sm:w-auto"
              >
                <span>Join BTech Corner</span>
                <ArrowDownRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:translate-y-0.5"
                  aria-hidden="true"
                />
              </LiquidLinkButton>
            </FadeUp>

            {/* Three Mini Liquid Glass Value Pills */}
            <StaggerContainer
              immediate
              staggerDelay={0.07}
              className="mt-10 grid grid-cols-1 gap-3.5 sm:grid-cols-3"
            >
              <StaggerItem>
                <div className="liquid-card liquid-card-hover group h-full p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] transition-transform duration-200 group-hover:scale-110">
                      <BookOpenCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span>Branch Scoped</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Notes, PYQs, and labs filtered automatically to your semester.
                  </p>
                </div>
              </StaggerItem>

              <StaggerItem>
                <div className="liquid-card liquid-card-hover group h-full p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] transition-transform duration-200 group-hover:scale-110">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span>Peer Attribution</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Every approved upload credits its authentic student contributor.
                  </p>
                </div>
              </StaggerItem>

              <StaggerItem>
                <div className="liquid-card liquid-card-hover group h-full p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] transition-transform duration-200 group-hover:scale-110">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span>Private Identity</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Enrollment and phone numbers remain protected via RLS.
                  </p>
                </div>
              </StaggerItem>
            </StaggerContainer>
          </div>

          {/* Right Brand Typography Artwork */}
          <div className="lg:col-span-5">
            <HeroBrandTypography />
          </div>
        </div>
      </div>

      {/* Liquid Glass Marquee Strip */}
      <div
        className="overflow-hidden border-t border-[var(--glass-stroke)] bg-[var(--glass-surface)] py-3.5 backdrop-blur-xl"
        aria-hidden="true"
      >
        <div className="animate-editorial-marquee">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span
              key={`${item}-${idx}`}
              className="inline-flex items-center gap-6 px-5 font-mono text-[11px] font-medium tracking-[0.22em] uppercase text-[var(--text-secondary)]"
            >
              <span>{item}</span>
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
