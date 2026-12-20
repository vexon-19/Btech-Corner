'use client';

import React, { useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

interface VerifiedRepBadgeProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md';
  showLabel?: boolean;
}

/**
 * Blue Verified College Representative badge.
 * Only render when backed by a server/database-verified active record in
 * `public.college_representatives` — never from editable profile fields.
 */
export function VerifiedRepBadge({
  className,
  size = 'sm',
  showLabel = false,
}: VerifiedRepBadgeProps) {
  const [open, setOpen] = useState(false);

  const iconClass =
    size === 'xs' ? 'h-3.5 w-3.5' : size === 'md' ? 'h-5 w-5' : 'h-4 w-4';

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
        aria-label="Verified College Representative"
        title="Verified College Representative"
        className="inline-flex shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
      >
        <BadgeCheck
          className={cn(iconClass, 'fill-[#2563EB] text-white drop-shadow-[0_1px_4px_rgba(37,99,235,0.45)]')}
          aria-hidden="true"
        />
      </button>

      {showLabel && (
        <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-blue-600 dark:text-sky-400">
          Verified Rep
        </span>
      )}

      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 max-w-[calc(100vw-2rem)] -translate-x-1/2 whitespace-normal rounded-lg border border-blue-500/35 bg-slate-950/92 px-2.5 py-1 text-center font-sans text-[10px] font-medium text-white shadow-lg sm:whitespace-nowrap"
        >
          Verified College Representative
        </span>
      )}
    </span>
  );
}
