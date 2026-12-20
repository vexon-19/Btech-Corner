'use client';

import React, { useId, useState } from 'react';
import { VerifiedRepBadge } from '@/components/ui/VerifiedRepBadge';
import { cn } from '@/lib/utils';

export interface SuperAdminBadgeProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md';
  showLabel?: boolean;
}

/**
 * Golden-Red Verified Super Admin badge.
 * Render ONLY when backed by a trusted server/database role check
 * (`role === 'super_admin' && !isSuspended`). Never infer from username or email.
 */
export function SuperAdminBadge({
  className,
  size = 'sm',
  showLabel = false,
}: SuperAdminBadgeProps) {
  const [open, setOpen] = useState(false);
  const uid = useId().replace(/:/g, '');
  const shieldGradId = `sa-shield-${uid}`;
  const rimGradId = `sa-rim-${uid}`;

  const iconClass =
    size === 'xs' ? 'h-[15px] w-[15px]' : size === 'md' ? 'h-[22px] w-[22px]' : 'h-[18px] w-[18px]';

  return (
    <span
      className={cn('relative inline-flex items-center gap-1 align-middle', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        onBlur={() => setOpen(false)}
        aria-label="Verified Super Admin"
        title="Verified Super Admin"
        className="inline-flex shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
      >
        <svg
          viewBox="0 0 24 24"
          className={cn(
            iconClass,
            'drop-shadow-[0_1px_5px_rgba(185,28,28,0.45)] transition-transform duration-150 hover:scale-105',
          )}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={shieldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="32%" stopColor="#F59E0B" />
              <stop offset="68%" stopColor="#DC2626" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </linearGradient>
            <linearGradient id={rimGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#991B1B" />
            </linearGradient>
          </defs>
          <path
            d="M12 1.75L4.25 4.85V11.2C4.25 16.05 7.56 20.58 12 22.25C16.44 20.58 19.75 16.05 19.75 11.2V4.85L12 1.75Z"
            fill={`url(#${shieldGradId})`}
            stroke={`url(#${rimGradId})`}
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 12.1L10.85 14.45L15.75 9.45"
            fill="none"
            stroke="#FFFBEB"
            strokeWidth="2.15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {showLabel && (
        <span className="inline-flex items-center rounded-full border border-amber-500/45 bg-gradient-to-r from-amber-500/18 via-orange-500/15 to-red-700/20 px-2 py-0.5 font-mono text-[9px] font-bold tracking-[0.14em] uppercase text-amber-700 dark:text-amber-300">
          Super Admin
        </span>
      )}

      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 max-w-[calc(100vw-2rem)] -translate-x-1/2 whitespace-normal rounded-lg border border-amber-400/50 bg-gradient-to-r from-stone-950 via-red-950 to-stone-950 px-2.5 py-1 text-center font-sans text-[10px] font-semibold text-amber-100 shadow-lg sm:whitespace-nowrap"
        >
          Verified Super Admin
        </span>
      )}
    </span>
  );
}

interface IdentityBadgeProps {
  isSuperAdmin?: boolean;
  isCollegeRep?: boolean;
  size?: 'xs' | 'sm' | 'md';
  showLabel?: boolean;
  className?: string;
}

/**
 * Centralized administrative verification badge renderer.
 * Hierarchy:
 *   1. Active Super Admin -> Golden-Red Verified Shield Badge
 *   2. Active College Representative -> Blue Verified Badge
 *   3. Ordinary student -> null
 */
export function IdentityBadge({
  isSuperAdmin = false,
  isCollegeRep = false,
  size = 'sm',
  showLabel = false,
  className,
}: IdentityBadgeProps) {
  if (isSuperAdmin) {
    return <SuperAdminBadge size={size} showLabel={showLabel} className={className} />;
  }
  if (isCollegeRep) {
    return <VerifiedRepBadge size={size} showLabel={showLabel} className={className} />;
  }
  return null;
}
