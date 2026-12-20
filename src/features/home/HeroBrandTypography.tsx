'use client';

import React from 'react';
import Image from 'next/image';
import { motion, useReducedMotion } from 'framer-motion';
import { SITE_CONFIG } from '@/config/site';
import { EDITORIAL_EASE } from '@/components/ui/MotionPrimitives';
import { cn } from '@/lib/utils';

export function HeroBrandTypography() {
  const prefersReduced = useReducedMotion();

  const composition = (
    <div
      className="relative flex flex-col items-center text-center select-none"
      aria-label={SITE_CONFIG.brandName}
    >
      {/* Subtle translucent radial glow behind composition — driven strictly by [data-theme] tokens */}
      <div
        aria-hidden="true"
        style={{ backgroundImage: 'var(--hero-brand-glow)' }}
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 h-[240px] w-[240px] max-w-[85vw] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl sm:h-[340px] sm:w-[340px] lg:h-[380px] lg:w-[380px]"
      />

      {/* Top BC Logo Mark — original navy + violet in Light Mode, theme-compatible variant in Dark Mode */}
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          prefersReduced
            ? { duration: 0 }
            : { duration: 0.65, delay: 0.05, ease: EDITORIAL_EASE }
        }
        className="mb-5 flex items-center justify-center sm:mb-6"
      >
        <Image
          src="/images/btech-corner-mark.webp"
          alt="BTech Corner emblem"
          width={120}
          height={120}
          priority
          unoptimized
          style={{ filter: 'var(--hero-brand-logo-filter)' }}
          className="hero-brand-logo-light h-[74px] w-[74px] bg-transparent object-contain sm:h-[88px] sm:w-[88px] lg:h-[96px] lg:w-[96px]"
        />
        <Image
          src="/images/btech-corner-mark-dark.png"
          alt="BTech Corner emblem"
          width={120}
          height={120}
          priority
          unoptimized
          style={{ filter: 'var(--hero-brand-logo-filter)' }}
          className="hero-brand-logo-dark h-[74px] w-[74px] bg-transparent object-contain sm:h-[88px] sm:w-[88px] lg:h-[96px] lg:w-[96px]"
        />
      </motion.div>

      {/* Primary Thin Geometric Title: BTECH */}
      <motion.span
        initial={prefersReduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          prefersReduced
            ? { duration: 0 }
            : { duration: 0.65, delay: 0.2, ease: EDITORIAL_EASE }
        }
        style={{
          color: 'var(--hero-brand-primary)',
          textShadow: 'var(--hero-brand-primary-shadow)',
        }}
        className={cn(
          'block whitespace-nowrap font-display font-light uppercase leading-[0.98] tracking-[0.18em] pl-[0.18em] sm:tracking-[0.26em] sm:pl-[0.26em]',
          'text-[clamp(1.95rem,9.2vw,3.9rem)] lg:text-[clamp(2.85rem,4.35vw,4.4rem)]',
        )}
      >
        BTECH
      </motion.span>

      {/* Sub-label: CORNER */}
      <motion.span
        initial={prefersReduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          prefersReduced
            ? { duration: 0 }
            : { duration: 0.68, delay: 0.36, ease: EDITORIAL_EASE }
        }
        style={{
          color: 'var(--hero-brand-accent)',
          textShadow: 'var(--hero-brand-accent-shadow)',
        }}
        className={cn(
          'mt-2 sm:mt-2.5 block whitespace-nowrap font-display font-light uppercase leading-none tracking-[0.34em] pl-[0.34em] sm:tracking-[0.52em] sm:pl-[0.52em]',
          'text-[clamp(0.88rem,3.6vw,1.5rem)] lg:text-[clamp(1.12rem,1.65vw,1.72rem)]',
        )}
      >
        CORNER
      </motion.span>
    </div>
  );

  if (prefersReduced) {
    return (
      <div className="relative flex w-full items-center justify-center py-6 sm:py-8 lg:min-h-[380px] lg:py-0">
        {composition}
      </div>
    );
  }

  return (
    <div className="relative flex w-full items-center justify-center py-6 sm:py-8 lg:min-h-[380px] lg:py-0">
      <motion.div
        animate={{ y: [0, -5, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
      >
        {composition}
      </motion.div>
    </div>
  );
}
