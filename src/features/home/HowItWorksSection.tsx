import React from 'react';
import { FadeUp, RevealText, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Verify Your Academic Identity',
    summary:
      'Register with your college, branch, academic year, and current semester. Private fields like enrollment and contact numbers remain strictly shielded.',
  },
  {
    step: '02',
    title: 'Enter Your Branch Workspace',
    summary:
      'Sign in once and land directly inside your verified branch context—accessing notes, practicals, announcements, and peer discussions without friction.',
  },
  {
    step: '03',
    title: 'Upload & Pass Quality Review',
    summary:
      'Submit structured PDFs, PPTs, or lab records with automatic account attribution. Approved submissions notify you and unlock public contributor credit.',
  },
  {
    step: '04',
    title: 'Study Smarter With AI & Peers',
    summary:
      'Use integrated tools to summarize approved notes, generate revision plans, practice MCQs, and resolve unit doubts alongside branch classmates.',
  },
];

export function HowItWorksSection() {
  return (
    <section className="relative overflow-hidden border-b border-[var(--glass-stroke)] py-20 lg:py-28">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/3 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-70"
      />
      <div className="relative mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-8 pb-12 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <FadeUp>
              <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
                How BTech Corner Works
              </span>
              <RevealText
                as="h2"
                className="mt-4 font-serif text-3xl leading-[1.14] font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl lg:text-5xl"
              >
                From scattered files to an enduring branch ecosystem.
              </RevealText>
            </FadeUp>
          </div>
          <div className="lg:col-span-5">
            <FadeUp delay={0.1}>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                Every step combines server-side academic permissions with clean, student-friendly
                workflows designed for everyday semester use.
              </p>
            </FadeUp>
          </div>
        </div>

        <StaggerContainer className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((item) => (
            <StaggerItem
              key={item.step}
              className="liquid-card liquid-card-hover flex flex-col justify-between p-7 sm:p-8"
            >
              <div>
                <span className="inline-flex rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[11px] font-semibold tracking-[0.16em] text-[var(--accent)]">
                  STEP {item.step}
                </span>
                <h3 className="mt-5 font-serif text-2xl font-medium leading-snug text-[var(--text-primary)]">
                  {item.title}
                </h3>
                <p className="mt-3.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {item.summary}
                </p>
              </div>
              <div
                className="mt-8 h-1 w-12 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)]"
                aria-hidden="true"
              />
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}
