import React from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { ProfileUnavailableNotice } from '@/components/auth/ProfileUnavailableNotice';
import { getAuthSessionState } from '@/lib/supabase/session';
import { AuthenticatedHomeHub } from '@/features/home/AuthenticatedHomeHub';
import { MobileHomeHub } from '@/features/home/MobileHomeHub';
import { HeroSection } from '@/features/home/HeroSection';
import { StatsSection } from '@/features/home/StatsSection';
import { LatestResourcesSection } from '@/features/home/LatestResourcesSection';
import { BentoFeaturesSection } from '@/features/home/BentoFeaturesSection';
import { AboutSection } from '@/features/home/AboutSection';
import { CategoriesSection } from '@/features/home/CategoriesSection';
import { HowItWorksSection } from '@/features/home/HowItWorksSection';
import { ContributionShowcaseSection } from '@/features/home/ContributionShowcaseSection';
import { CommunitySection } from '@/features/home/CommunitySection';
import { AISection } from '@/features/home/AISection';
import { TestimonialsSection } from '@/features/home/TestimonialsSection';
import { CtaSection } from '@/features/home/CtaSection';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const sessionState = await getAuthSessionState();

  // Signed-in students always receive the focused, app-like home dashboard
  // at every viewport width — no oversized marketing hero or promo sections.
  if (sessionState.status === 'ready') {
    return <AuthenticatedHomeHub ctx={sessionState.context} />;
  }

  if (sessionState.status === 'profile_unavailable') {
    return <ProfileUnavailableNotice retryHref="/" />;
  }

  return (
    <>
      {/* App-like compact mobile homepage for logged-out visitors */}
      <MobileHomeHub />

      {/* Mobile-native expandable overview (zero desktop-sized sections inside mobile) */}
      <div className="px-4 pb-6 md:hidden">
        <details className="group overflow-hidden rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)]">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 py-3 text-[15px] font-semibold text-[var(--text-primary)]">
            <span>More about BTech Corner</span>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="space-y-4 border-t border-[var(--glass-stroke)] p-4">
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              Built for engineering students across India to share verified notes, PYQs,
              discussions, hackathons, and project teams in one calm workspace.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
                <p className="text-sm font-semibold text-[var(--text-primary)]">Verified Library</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Moderation-checked notes &amp; papers
                </p>
              </div>
              <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
                <p className="text-sm font-semibold text-[var(--text-primary)]">Campus + India</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Switch local &amp; nationwide feeds
                </p>
              </div>
              <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
                <p className="text-sm font-semibold text-[var(--text-primary)]">Project Teams</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Collaborate across branches
                </p>
              </div>
              <div className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
                <p className="text-sm font-semibold text-[var(--text-primary)]">SHREE AI</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Hinglish &amp; English study help
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href="/about"
                className="inline-flex h-10 flex-1 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface)] px-4 text-sm font-medium text-[var(--text-primary)]"
              >
                About Platform
              </Link>
              <Link
                href="/founder"
                className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-full bg-[var(--accent-soft)] px-4 text-sm font-semibold text-[var(--accent)]"
              >
                <span>Founder Story</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </details>
      </div>

      {/* Full editorial desktop experience preserved intact */}
      <div className="hidden md:block">
        <HeroSection />
        <StatsSection />
        <LatestResourcesSection />
        <BentoFeaturesSection />
        <AboutSection />
        <CategoriesSection />
        <HowItWorksSection />
        <ContributionShowcaseSection />
        <CommunitySection />
        <AISection />
        <TestimonialsSection />
        <CtaSection />
      </div>
    </>
  );
}
