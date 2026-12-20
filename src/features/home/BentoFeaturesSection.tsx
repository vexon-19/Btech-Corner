import React from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Award,
  Bookmark,
  BookOpen,
  MessageSquare,
  Sparkles,
  Users,
} from 'lucide-react';
import { FadeUp, RevealText, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';

const BENTO_FEATURES = [
  {
    id: 'resources',
    title: 'Study Resources',
    eyebrow: '01 / Structured Archive',
    description:
      'Access unit-wise notes, previous year question papers, lab experiments, practical manuals, and PPTs filtered to your exact branch and semester.',
    href: '/resources',
    cta: 'Browse Library',
    icon: BookOpen,
    spanClass: 'lg:col-span-7',
    highlights: ['Notes & PYQs', 'Lab Manuals', 'PDF Preview'],
  },
  {
    id: 'community',
    title: 'Student Community',
    eyebrow: '02 / Branch Peers',
    description:
      'Discover classmates inside your authenticated branch environment while keeping private enrollment numbers protected.',
    href: '/community',
    cta: 'Explore Community',
    icon: Users,
    spanClass: 'lg:col-span-5',
    highlights: ['Cohort Discovery', 'Privacy Protected'],
  },
  {
    id: 'discussions',
    title: 'Discussions',
    eyebrow: '03 / Academic Q&A',
    description:
      'Ask subject doubts, request missing unit guides, and collaborate across branches cleanly.',
    href: '/dashboard',
    cta: 'Open Discussions',
    icon: MessageSquare,
    spanClass: 'lg:col-span-4',
    highlights: ['Branch Threads', 'Peer Help'],
  },
  {
    id: 'bookmarks',
    title: 'Bookmarks',
    eyebrow: '04 / Exam Revision',
    description:
      'Save essential lecture PDFs, formula guides, and lab manuals into your personal dashboard collection.',
    href: '/dashboard/bookmarks',
    cta: 'View Saved Items',
    icon: Bookmark,
    spanClass: 'lg:col-span-4',
    highlights: ['Instant Pinning', 'Recent History'],
  },
  {
    id: 'contributions',
    title: 'Student Contributions',
    eyebrow: '05 / Authentic Attribution',
    description:
      'Upload materials once, track review status, and earn contributor badges from real peer helpful votes.',
    href: '/contributors',
    cta: 'Contributor System',
    icon: Award,
    spanClass: 'lg:col-span-4',
    highlights: ['Verified Credit', 'Milestone Badges'],
  },
  {
    id: 'ai',
    title: 'AI Study Assistant',
    eyebrow: '06 / Intelligent Learning',
    description:
      'Built for structured concept explanations, PDF summaries, MCQ practice drills, and custom mid-sem revision plans with secure server-side controls.',
    href: '/ai-assistant',
    cta: 'Explore AI Companion',
    icon: Sparkles,
    spanClass: 'lg:col-span-12',
    highlights: ['PDF Summaries', 'Revision Plans', 'Exam MCQs'],
  },
];

export function BentoFeaturesSection() {
  return (
    <section className="relative py-20 lg:py-24">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs tracking-[0.2em] uppercase text-[var(--accent)]">
              Platform Capabilities
            </p>
            <RevealText
              as="h2"
              className="mt-2.5 font-serif text-3xl font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl"
            >
              Everything an engineering student needs—unified in glass clarity.
            </RevealText>
          </div>
          <FadeUp>
            <p className="max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
              Designed around real semester workflows: organized materials, verified attribution,
              private cohorts, and intelligent study companions.
            </p>
          </FadeUp>
        </div>

        <StaggerContainer className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-12">
          {BENTO_FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <StaggerItem key={item.id} className={item.spanClass}>
                <Link
                  href={item.href}
                  className="liquid-card liquid-card-hover group flex h-full flex-col justify-between p-6 sm:p-7"
                >
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--accent-soft)_0%,rgba(139,92,246,0.12)_100%)] text-[var(--accent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] transition-transform duration-200 group-hover:scale-110">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--text-muted)]">
                        {item.eyebrow}
                      </span>
                    </div>

                    <h3 className="mt-5 font-serif text-2xl font-medium text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)]">
                      {item.title}
                    </h3>
                    <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4">
                    <div className="flex flex-wrap gap-1.5">
                      {item.highlights.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)]">
                      <span>{item.cta}</span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </Link>
              </StaggerItem>
            );
          })}
        </StaggerContainer>
      </div>
    </section>
  );
}
