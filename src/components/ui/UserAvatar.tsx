'use client';

import React, { useState } from 'react';
import { cn, getUserInitials } from '@/lib/utils';

export { getUserInitials };

const SIZE_MAP = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-10 w-10 text-xs',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
  hero: 'h-28 w-28 sm:h-32 sm:w-32 text-2xl sm:text-3xl',
} as const;

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: keyof typeof SIZE_MAP;
  className?: string;
}

/**
 * Circular avatar displaying the user's actual photo with automatic graceful
 * fallback to styled initials whenever avatarUrl is absent or fails to load.
 */
export function UserAvatar({
  name,
  avatarUrl,
  size = 'md',
  className,
}: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const trimmedUrl = avatarUrl?.trim() || '';
  const showImage = Boolean(trimmedUrl && failedUrl !== trimmedUrl);
  const initials = getUserInitials(name);

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-strong)] bg-gradient-to-br from-[var(--accent)] to-[#18387D] font-semibold tracking-wide text-white select-none',
        SIZE_MAP[size],
        className,
      )}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={trimmedUrl}
          alt={name ? `${name} profile picture` : 'Profile picture'}
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(trimmedUrl)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </span>
  );
}
