import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';

interface NavbarLogoMarkProps {
  className?: string;
  priority?: boolean;
}

/**
 * Canonical BTech Corner brand mark shared verbatim between the navbar and footer.
 */
export function NavbarLogoMark({ className, priority = false }: NavbarLogoMarkProps) {
  return (
    <Link
      href="/"
      aria-label="BTech Corner Home"
      className={cn(
        'inline-flex shrink-0 items-center justify-center border-0 bg-transparent p-0 shadow-none backdrop-blur-none transition-transform duration-200 ease-out hover:scale-105 active:scale-[0.97] motion-reduce:transition-none motion-reduce:hover:scale-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]',
        className,
      )}
    >
      <Image
        src="/images/btech-corner-mark.webp"
        alt="BTech Corner Home"
        width={44}
        height={44}
        priority={priority}
        unoptimized
        className="block h-9 w-9 bg-transparent object-contain sm:h-[44px] sm:w-[44px]"
      />
    </Link>
  );
}
