import type { Metadata } from 'next';
import { ArrowUpRight, BookCheck, Compass, Layers, Users2 } from 'lucide-react';
import { SITE_CONFIG } from '@/config/site';
import { FadeUp, RevealText, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';

export const metadata: Metadata = {
  title: 'About',
  description:
    'Why BTech Corner exists, the problem of scattered academic materials, and how branch-wise student collaboration creates lasting value.',
};

const SCATTERED_PROBLEMS = [
  {
    index: '01',
    title: 'Ephemeral Chat Forwards',
    detail:
      'Important lecture PDFs and exam hints vanish under hundreds of unrelated messages within days.',
  },
  {
    index: '02',
    title: 'Broken Cloud Links',
    detail:
      'Unorganized drive folders go private, expire after graduation, or mix unrelated semesters together.',
  },
  {
    index: '03',
    title: 'Missing Subject Metadata',
    detail:
      'Files shared without branch, semester, unit, or academic session force students to open dozens of documents just to verify relevance.',
  },
  {
    index: '04',
    title: 'Zero Contributor Recognition',
    detail:
      'Students who spend hours creating clear handwritten notes rarely receive proper academic credit.',
  },
];

const STUDENT_BENEFITS = [
  {
    icon: Layers,
    title: 'Branch-First Academic Organization',
    body: 'Students immediately access materials filtered to their college, branch, and current semester without repetitive manual searches.',
  },
  {
    icon: BookCheck,
    title: 'Verified, Structured Archive',
    body: 'Notes, previous year question papers, practical manuals, lab records, PPTs, and assignments live side by side with clear unit tagging.',
  },
  {
    icon: Users2,
    title: 'Peer-to-Peer Branch Collaboration',
    body: 'Classmates connect inside focused branch discussions, request missing unit guides, and learn faster together.',
  },
  {
    icon: Compass,
    title: 'Built for Academic & Skill Growth',
    body: 'Beyond exam survival, organized technical references and AI-assisted revision tools help students strengthen core engineering mastery.',
  },
];

export default function AboutPage() {
  return (
    <div>
      {/* Masthead */}
      <section className="relative overflow-hidden border-b border-[var(--glass-stroke)] py-20 lg:py-28">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-24 -left-16 h-96 w-96 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
          <div className="absolute top-1/3 right-0 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-75" />
        </div>

        <div className="relative mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
          <FadeUp>
            <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
              About {SITE_CONFIG.brandName}
            </span>
          </FadeUp>
          <RevealText
            as="h1"
            className="mt-4 max-w-4xl font-serif text-4xl leading-[1.08] font-medium tracking-tight text-[var(--text-primary)] sm:text-6xl lg:text-7xl"
          >
            Built so engineering students spend time learning, not hunting files.
          </RevealText>
          <FadeUp delay={0.14} className="liquid-card mt-8 grid grid-cols-1 gap-8 p-7 sm:p-8 lg:grid-cols-12">
            <p className="text-lg leading-relaxed text-[var(--text-secondary)] lg:col-span-7">
              BTech Corner is a collaborative academic ecosystem initiated at{' '}
              <span className="font-medium text-[var(--text-primary)]">
                {SITE_CONFIG.institution.name}
              </span>
              . Our purpose is straightforward: replace fragmented WhatsApp forwards and dead cloud
              links with a structured, moderated, branch-aware knowledge platform.
            </p>
            <div className="flex flex-col justify-between border-l-2 border-[var(--accent)] pl-6 lg:col-span-5">
              <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[var(--text-muted)]">
                Core Ethos
              </p>
              <p className="mt-2 font-serif text-2xl font-medium text-[var(--text-primary)]">
                {SITE_CONFIG.tagline}
              </p>
            </div>
          </FadeUp>
        </div>
      </section>

      {/* Why BTech Corner Exists & Scattered Resources Problem */}
      <section className="relative border-b border-[var(--glass-stroke)] py-20 lg:py-28">
        <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-5">
              <FadeUp>
                <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
                  01 / Why BTech Corner Exists
                </span>
                <RevealText
                  as="h2"
                  className="mt-4 font-serif text-3xl leading-[1.15] font-medium text-[var(--text-primary)] sm:text-4xl"
                >
                  The hidden cost of scattered study resources.
                </RevealText>
                <p className="mt-5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Every engineering batch creates valuable lecture notes, lab observations, and
                  solved question papers—yet almost all of it disappears into unsearchable chat
                  threads once a semester ends.
                </p>
                <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                  BTech Corner exists to preserve that collective student effort inside an
                  organized repository where quality is reviewed, contributors are credited, and
                  every incoming batch starts stronger than the last.
                </p>
              </FadeUp>
            </div>

            <StaggerContainer className="liquid-card overflow-hidden p-3 sm:p-4 lg:col-span-7">
              <div className="divide-y divide-[var(--glass-stroke)]">
                {SCATTERED_PROBLEMS.map((item) => (
                  <StaggerItem
                    key={item.index}
                    className="grid grid-cols-1 gap-3 rounded-2xl p-5 transition-colors hover:bg-[var(--glass-surface-subtle)] sm:grid-cols-12 sm:gap-6"
                  >
                    <span className="font-mono text-xs font-semibold text-[var(--accent)] sm:col-span-2">
                      {item.index}
                    </span>
                    <div className="sm:col-span-10">
                      <h3 className="text-base font-semibold text-[var(--text-primary)]">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {item.detail}
                      </p>
                    </div>
                  </StaggerItem>
                ))}
              </div>
            </StaggerContainer>
          </div>
        </div>
      </section>

      {/* Mission & Vision Split */}
      <section className="relative overflow-hidden border-b border-[var(--glass-stroke)] py-20 lg:py-28">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute top-1/2 left-1/3 h-80 w-80 -translate-y-1/2 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-70" />
        </div>
        <div className="relative mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
            <FadeUp className="liquid-glass-strong rounded-3xl p-8 sm:p-10">
              <span className="inline-flex rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
                02 / Our Mission
              </span>
              <h2 className="mt-4 font-serif text-3xl font-medium leading-snug text-[var(--text-primary)]">
                Enable seamless branch-level academic collaboration.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                Create a collaborative academic platform where engineering students can access
                verified resources, share knowledge with authentic attribution, interact with
                classmates from their own branches, and improve both their academic performance and
                professional readiness.
              </p>
            </FadeUp>

            <FadeUp delay={0.12} className="liquid-glass-strong rounded-3xl p-8 sm:p-10">
              <span className="inline-flex rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
                03 / Our Vision
              </span>
              <h2 className="mt-4 font-serif text-3xl font-medium leading-snug text-[var(--text-primary)]">
                A trusted academic standard across engineering campuses.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                Starting carefully at {SITE_CONFIG.institution.shortName}, we envision a student-led
                ecosystem where peer-verified notes, contextual AI study workflows, and disciplined
                branch communities become part of every B.Tech student’s daily routine.
              </p>
            </FadeUp>
          </div>
        </div>
      </section>

      {/* Importance of Collaboration & Benefits */}
      <section className="relative border-b border-[var(--glass-stroke)] py-20 lg:py-28">
        <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
          <div className="mb-14 max-w-3xl">
            <FadeUp>
              <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
                04 / Why Student Collaboration Matters
              </span>
              <RevealText
                as="h2"
                className="mt-4 font-serif text-3xl leading-[1.15] font-medium text-[var(--text-primary)] sm:text-4xl"
              >
                How every student benefits when knowledge compounds.
              </RevealText>
            </FadeUp>
          </div>

          <StaggerContainer className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {STUDENT_BENEFITS.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <StaggerItem
                  key={benefit.title}
                  className="liquid-card liquid-card-hover p-8"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 font-serif text-2xl font-medium text-[var(--text-primary)]">
                    {benefit.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {benefit.body}
                  </p>
                </StaggerItem>
              );
            })}
          </StaggerContainer>

          <FadeUp
            delay={0.16}
            className="liquid-glass-strong relative mt-14 flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-3xl p-8"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full bg-[var(--ambient-sky)] blur-3xl"
            />
            <div className="relative">
              <h3 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
                Meet the student behind BTech Corner
              </h3>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Read {SITE_CONFIG.founder.name}’s story and the roadmap ahead for IPS Academy,
                Indore.
              </p>
            </div>
            <div className="relative flex flex-wrap gap-3">
              <LiquidLinkButton href="/founder" variant="secondary" size="md" className="rounded-full">
                <span>Founder Page</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </LiquidLinkButton>
              <LiquidLinkButton href="/register" variant="pill" size="md">
                <span>Join BTech Corner</span>
              </LiquidLinkButton>
            </div>
          </FadeUp>
        </div>
      </section>
    </div>
  );
}
