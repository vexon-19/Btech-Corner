'use client';

import React from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

interface ShreeBrandLogoProps {
  iconOnly?: boolean;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}

export function ShreeBrandLogo({
  iconOnly = false,
  size = 'md',
  showTagline = false,
  className,
}: ShreeBrandLogoProps) {
  const iconDimensions =
    size === 'sm'
      ? 'h-7 w-7'
      : size === 'lg'
        ? 'h-12 w-12 sm:h-14 sm:w-14'
        : 'h-9 w-9';

  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2.5 select-none', className)}>
      <span
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center bg-transparent',
          iconDimensions,
        )}
      >
        <Image
          src="/images/btech-corner-mark.png"
          alt="BTech Corner — SHREE AI"
          width={96}
          height={96}
          unoptimized
          className="hero-brand-logo-light h-full w-full bg-transparent object-contain"
        />
        <Image
          src="/images/btech-corner-mark-dark.png"
          alt="BTech Corner — SHREE AI"
          width={96}
          height={96}
          unoptimized
          className="hero-brand-logo-dark h-full w-full bg-transparent object-contain"
        />
      </span>

      {!iconOnly && (
        <span className="flex min-w-0 flex-col leading-none">
          <span
            className={cn(
              'whitespace-nowrap font-sans font-bold tracking-[0.12em] uppercase text-[var(--text-primary)]',
              size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-lg' : 'text-sm',
            )}
          >
            SHREE <span className="text-[var(--accent)]">AI</span>
          </span>
          {showTagline && (
            <span className="mt-1 font-mono text-[9px] font-medium leading-tight tracking-[0.16em] uppercase text-[var(--text-secondary)]">
              Your Intelligent Study Companion
            </span>
          )}
        </span>
      )}
    </span>
  );
}
