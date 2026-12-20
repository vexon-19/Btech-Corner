import React from 'react';
import { cn } from '@/lib/utils';

interface BrandMarkProps {
  className?: string;
  showTagline?: boolean;
  inverted?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandMark({
  className,
  showTagline = false,
  inverted = false,
  size = 'md',
}: BrandMarkProps) {
  const boxSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';

  return (
    <span className={cn('inline-flex items-center gap-3 select-none', className)}>
      <span
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center rounded-xl border transition-all duration-200',
          boxSize,
          inverted
            ? 'border-[var(--border-inverse)] bg-[var(--bg-inverse-elevated)] text-[var(--text-on-inverse)]'
            : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-primary)] shadow-[0_4px_14px_-4px_rgba(16,27,53,0.12)] backdrop-blur-md',
        )}
        aria-hidden="true"
      >
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
          <path
            d="M7 23V9H16.5C19.5376 9 22 11.2386 22 14C22 16.05 20.65 17.81 18.72 18.57C21.1 19.22 22.75 21.15 22.75 23.45C22.75 23.64 22.73 23.82 22.7 24"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="square"
          />
          <path d="M12 9V23" stroke="currentColor" strokeWidth="1.75" />
          <path d="M18 24H25V17" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="square" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            'font-sans font-bold tracking-[0.12em] uppercase',
            size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-base' : 'text-sm',
            inverted ? 'text-[var(--text-on-inverse)]' : 'text-[var(--text-primary)]',
          )}
        >
          BTECH <span className="text-[var(--accent)]">CORNER</span>
        </span>
        {showTagline && (
          <span
            className={cn(
              'mt-1 font-mono text-[9px] font-medium tracking-[0.22em] uppercase',
              inverted ? 'text-[var(--text-on-inverse-muted)]' : 'text-[var(--text-secondary)]',
            )}
          >
            LEARN. SHARE. GROW.
          </span>
        )}
      </span>
    </span>
  );
}
