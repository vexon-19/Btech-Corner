import React from 'react';
import { ChevronDown } from 'lucide-react';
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

export default function HomePage() {
  return (
    <>
      {/* App-like compact mobile homepage */}
      <MobileHomeHub />

      {/* Mobile expandable overview (long explanations moved lower & collapsed) */}
      <div className="px-4 pb-6 md:hidden">
        <details className="group overflow-hidden rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)]">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3.5 text-sm font-semibold text-[var(--text-primary)]">
            <span>More about BTech Corner</span>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="border-t border-[var(--glass-stroke)] text-sm">
            <StatsSection />
            <AboutSection />
            <HowItWorksSection />
            <CtaSection />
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
