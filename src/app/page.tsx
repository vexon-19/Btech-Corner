import React from 'react';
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
    </>
  );
}
