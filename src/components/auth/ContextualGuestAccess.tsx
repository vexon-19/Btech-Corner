import React from 'react';
import Image from 'next/image';
import {
  Award,
  BookOpenCheck,
  Briefcase,
  Calendar,
  CheckCircle2,
  LogIn,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';
import { PopIn } from '@/components/ui/MotionPrimitives';
import { sanitizeInternalRedirectPath } from '@/lib/safe-redirect';
import { cn } from '@/lib/utils';

export type GuestAccessVariant =
  | 'teams'
  | 'community'
  | 'resources'
  | 'events'
  | 'rankings'
  | 'opportunities'
  | 'ai-assistant'
  | 'profile';

interface VariantConfig {
  eyebrow: string;
  heading: string;
  description: string;
  primaryCta: string;
  secondaryCta: string;
  panelTitle: string;
  panelSubtitle: string;
  benefits: string[];
  trustNote: string;
  ambientA: string;
  ambientB: string;
  badgeTone: string;
  accentDot: string;
  Icon: typeof Users;
  useBrandLogo?: boolean;
}

const VARIANT_MAP: Record<GuestAccessVariant, VariantConfig> = {
  teams: {
    eyebrow: 'Teams & Projects Workspace',
    heading: 'Your Next Big Project Starts With a Team.',
    description:
      'Sign in or create your account to discover engineering teams, collaborate with talented students and build something meaningful.',
    primaryCta: 'Sign In',
    secondaryCta: 'Create Free Account',
    panelTitle: 'Inside Teams & Projects',
    panelSubtitle: 'Built for hackathons, mini-projects, and capstone builds.',
    benefits: [
      'Create teams with unique @usernames, invite links, and member limits.',
      'Join college-only or All-India teams looking for your engineering skills.',
      'Manage tasks, announcements, shared files, and project showcases together.',
    ],
    trustNote: 'Private team workspaces and files stay restricted to approved members.',
    ambientA: 'bg-violet-500/18',
    ambientB: 'bg-indigo-500/18',
    badgeTone: 'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
    accentDot: 'bg-violet-500',
    Icon: Users,
  },
  community: {
    eyebrow: 'All-India Student Community',
    heading: 'Join the BTech Corner Community.',
    description:
      'Connect with engineering students, share your ideas, showcase your work and become part of the community.',
    primaryCta: 'Sign In',
    secondaryCta: 'Join the Community',
    panelTitle: 'What You Unlock',
    panelSubtitle: 'Two curated spaces: your campus and all of India.',
    benefits: [
      'Switch seamlessly between My College Feed and the nationwide India Feed.',
      'Post project demos, doubts, hackathon wins, and resource requests.',
      'Like, bookmark, reply in nested threads, and follow fellow engineers.',
    ],
    trustNote: 'Branch and college identity checks are enforced server-side via RLS.',
    ambientA: 'bg-sky-500/18',
    ambientB: 'bg-cyan-500/16',
    badgeTone: 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300',
    accentDot: 'bg-sky-500',
    Icon: MessageSquare,
  },
  resources: {
    eyebrow: 'Study Hub · Members Only',
    heading: 'Your Study Hub Awaits.',
    description:
      'Sign in to explore engineering notes, previous-year papers, presentations, study materials and resources shared by students.',
    primaryCta: 'Sign In',
    secondaryCta: 'Create Free Account',
    panelTitle: 'Protected Academic Library',
    panelSubtitle: 'Auto-scoped to your registered college and branch.',
    benefits: [
      'My College Resources preselected automatically, plus All-India search.',
      'In-platform previews for PDF, PPTX, DOCX, XLSX, CSV, TXT, and images.',
      'Moderated quality with uploader download and anonymity controls.',
    ],
    trustNote: 'Listings, previews, and downloads are verified on every request.',
    ambientA: 'bg-blue-500/18',
    ambientB: 'bg-indigo-500/16',
    badgeTone: 'border-blue-500/35 bg-blue-500/12 text-blue-700 dark:text-sky-300',
    accentDot: 'bg-blue-500',
    Icon: BookOpenCheck,
  },
  events: {
    eyebrow: 'Campus & National Events',
    heading: "Discover What's Happening Around You.",
    description:
      'Sign in to discover engineering events, workshops, competitions and opportunities from colleges across India.',
    primaryCta: 'Sign In',
    secondaryCta: 'Explore After Sign In',
    panelTitle: 'Official Event Discovery',
    panelSubtitle: 'Published by authorized College Reps and Super Admin.',
    benefits: [
      'See verified events belonging to your college and All-India hackathons.',
      'Filter upcoming and past workshops, coding contests, and tech fests.',
      'Direct registration links, venue details, and organizer attribution.',
    ],
    trustNote: 'Only authorized representatives and Super Admin can publish events.',
    ambientA: 'bg-amber-500/18',
    ambientB: 'bg-orange-500/16',
    badgeTone: 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300',
    accentDot: 'bg-amber-500',
    Icon: Calendar,
  },
  rankings: {
    eyebrow: 'Community Rankings & Recognition',
    heading: 'Discover the Student Community Rankings.',
    description:
      'Sign in to explore contributor rankings, student achievements and community recognition.',
    primaryCta: 'Sign In',
    secondaryCta: 'Create Account',
    panelTitle: 'Verified Merit Leaderboard',
    panelSubtitle: 'Every rank comes from real approved contributions.',
    benefits: [
      'Track top note contributors, helpful voters, and total downloads.',
      'Unlock achievement badges earned automatically through moderation.',
      'Spot verified Super Admins and Blue-Tick College Representatives.',
    ],
    trustNote: 'Private student contact and enrollment records remain hidden.',
    ambientA: 'bg-emerald-500/18',
    ambientB: 'bg-amber-500/14',
    badgeTone: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    accentDot: 'bg-emerald-500',
    Icon: Award,
  },
  opportunities: {
    eyebrow: 'Career & Growth',
    heading: 'Unlock Student Opportunities Across India.',
    description:
      'Sign in to explore verified internships, fellowships, scholarships, and student programmes curated for engineering students.',
    primaryCta: 'Sign In',
    secondaryCta: 'Create Account',
    panelTitle: 'Curated Opportunities Feed',
    panelSubtitle: 'Reviewed before publishing for student safety.',
    benefits: [
      'Discover internships, open-source fellowships, and campus ambassador roles.',
      'Filter by domain, deadline, and eligibility for B.Tech, B.E., Diploma, and M.Tech.',
      'Submit legitimate opportunities for peer review and community visibility.',
    ],
    trustNote: 'External opportunities are screened to help avoid spam and dead links.',
    ambientA: 'bg-indigo-500/18',
    ambientB: 'bg-emerald-500/15',
    badgeTone: 'border-indigo-500/35 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
    accentDot: 'bg-indigo-500',
    Icon: Briefcase,
  },
  'ai-assistant': {
    eyebrow: 'SHREE AI · Official Companion',
    heading: 'Meet SHREE AI — Your Study Companion.',
    description:
      'Sign in to chat with SHREE AI in natural English and Hinglish, understand complex engineering concepts step by step, and discover BTech Corner resources.',
    primaryCta: 'Sign In',
    secondaryCta: 'Create Free Account',
    panelTitle: 'Built for BTech Corner Students',
    panelSubtitle: 'Platform-aware study guidance powered by Gemini.',
    benefits: [
      'Clear step-by-step explanations for DSA, DBMS, OS, CN, and coding labs.',
      'Natural Hinglish and English conversation with follow-up memory.',
      'Guided help for uploading notes, joining teams, and navigating features.',
    ],
    trustNote: 'Chat histories are private to your authenticated account.',
    ambientA: 'bg-violet-500/20',
    ambientB: 'bg-fuchsia-500/15',
    badgeTone: 'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
    accentDot: 'bg-violet-500',
    Icon: Sparkles,
    useBrandLogo: true,
  },
  profile: {
    eyebrow: 'Your Student Identity',
    heading: 'Your BTech Corner Journey Starts Here.',
    description:
      'Sign in to access your profile, connect with students and manage your activities.',
    primaryCta: 'Sign In',
    secondaryCta: 'Create Account',
    panelTitle: 'Your Academic Portfolio',
    panelSubtitle: 'Private by default, customizable on your terms.',
    benefits: [
      'Claim a unique /@username profile showcasing your skills and projects.',
      'Control college, branch, and semester visibility anytime in Settings.',
      'Manage uploads, bookmarks, followers, and notification preferences.',
    ],
    trustNote: 'Enrollment numbers, email, and mobile numbers are always private.',
    ambientA: 'bg-slate-500/16',
    ambientB: 'bg-sky-500/16',
    badgeTone: 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
    accentDot: 'bg-[var(--accent)]',
    Icon: User,
  },
};

interface ContextualGuestAccessProps {
  variant: GuestAccessVariant;
  nextPath: string;
}

export function ContextualGuestAccess({ variant, nextPath }: ContextualGuestAccessProps) {
  const cfg = VARIANT_MAP[variant];
  const Icon = cfg.Icon;
  const safeNext = sanitizeInternalRedirectPath(nextPath, '/');
  const loginHref = `/login?next=${encodeURIComponent(safeNext)}`;
  const registerHref = `/register?next=${encodeURIComponent(safeNext)}`;

  return (
    <section className="relative min-h-[78vh] overflow-hidden border-b border-[var(--glass-stroke)] py-14 sm:py-20 lg:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className={cn('absolute -top-24 -left-16 h-96 w-96 rounded-full blur-3xl', cfg.ambientA)} />
        <div className={cn('absolute right-0 bottom-0 h-96 w-96 rounded-full blur-3xl', cfg.ambientB)} />
      </div>

      <div className="relative mx-auto max-w-[1120px] px-5 sm:px-8">
        <PopIn immediate className="liquid-card overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Main Invitation Panel */}
            <div className="flex flex-col justify-center p-8 sm:p-12 lg:col-span-7">
              <div
                className={cn(
                  'inline-flex w-fit items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-[11px] font-semibold tracking-[0.14em] uppercase',
                  cfg.badgeTone,
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{cfg.eyebrow}</span>
              </div>

              <h1 className="mt-5 font-serif text-3xl leading-[1.12] font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl lg:text-5xl">
                {cfg.heading}
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                {cfg.description}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <LiquidLinkButton href={loginHref} variant="primary" size="lg" className="rounded-full">
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>{cfg.primaryCta}</span>
                </LiquidLinkButton>
                <LiquidLinkButton href={registerHref} variant="secondary" size="lg" className="rounded-full">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{cfg.secondaryCta}</span>
                </LiquidLinkButton>
              </div>
            </div>

            {/* Contextual Feature Highlights */}
            <div className="flex flex-col justify-between border-t border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-8 sm:p-10 lg:col-span-5 lg:border-t-0 lg:border-l">
              <div>
                <div className="flex items-center gap-3">
                  {cfg.useBrandLogo ? (
                    <Image
                      src="/images/btech-corner-mark.webp"
                      alt="SHREE AI — BTech Corner"
                      width={40}
                      height={40}
                      unoptimized
                      className="h-10 w-10 shrink-0 object-contain"
                    />
                  ) : (
                    <span
                      className={cn(
                        'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-sm',
                        cfg.badgeTone,
                      )}
                      aria-hidden="true"
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                  )}
                  <div>
                    <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                      {cfg.panelTitle}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">{cfg.panelSubtitle}</p>
                  </div>
                </div>

                <ul className="mt-6 space-y-3.5 text-sm leading-relaxed text-[var(--text-primary)]">
                  {cfg.benefits.map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
                        aria-hidden="true"
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 flex items-start gap-2.5 border-t border-[var(--border-default)] pt-5 text-xs text-[var(--text-secondary)]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span>{cfg.trustNote}</span>
              </div>
            </div>
          </div>
        </PopIn>
      </div>
    </section>
  );
}
