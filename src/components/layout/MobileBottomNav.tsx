'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Home, MessageSquare, User } from 'lucide-react';
import { cn } from '@/lib/utils';

const MOBILE_PRIMARY_TABS = [
  { label: 'Home', href: '/', icon: Home },
  { label: 'Study Hub', href: '/resources', icon: BookOpen },
  { label: 'Community', href: '/community', icon: MessageSquare },
  { label: 'Profile', href: '/profile', icon: User },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();

  // Hide on admin panel where AdminShell provides its own navigation workspace
  if (pathname.startsWith('/admin')) {
    return null;
  }

  return (
    <nav
      aria-label="Mobile Primary Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--glass-stroke)] bg-[var(--glass-fallback-strong)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl xl:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-4 items-center px-2">
        {MOBILE_PRIMARY_TABS.map((tab) => {
          const Icon = tab.icon;
          const active =
            tab.href === '/'
              ? pathname === '/'
              : tab.href === '/resources'
                ? pathname.startsWith('/resources') || pathname.startsWith('/study-hub')
                : tab.href === '/profile'
                  ? pathname === '/profile' ||
                    pathname.startsWith('/dashboard/profile') ||
                    pathname.startsWith('/u/')
                  : pathname.startsWith(tab.href);

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 transition-colors active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
                active
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <span
                className={cn(
                  'flex h-7 w-11 items-center justify-center rounded-full transition-colors',
                  active && 'bg-[var(--accent-soft)]',
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              </span>
              <span className={cn('truncate text-[10px] leading-none', active ? 'font-semibold' : 'font-medium')}>
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
