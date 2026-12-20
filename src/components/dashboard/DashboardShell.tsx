'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Award,
  Bookmark,
  BookOpen,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Rocket,
  Settings,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  Users,
} from 'lucide-react';
import type { AuthenticatedContext } from '@/types/auth';
import { isStaffRole } from '@/lib/roles';
import { notifyAuthSessionUpdated } from '@/lib/auth-events';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { cn } from '@/lib/utils';

interface DashboardShellProps {
  context: AuthenticatedContext;
  children: React.ReactNode;
}

export function DashboardShell({ context, children }: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const navLinks = [
    { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
    { label: 'My Profile', href: '/profile', icon: User },
    { label: 'Verification', href: '/dashboard/verification', icon: ShieldCheck },
    { label: 'Upload Resource', href: '/dashboard/upload', icon: Upload },
    { label: 'My Uploads', href: '/dashboard/uploads', icon: FileCheck2 },
    { label: 'Bookmarks & Recent', href: '/dashboard/bookmarks', icon: Bookmark },
    { label: 'Branch Peers', href: '/dashboard/peers', icon: Users },
    { label: 'Teams & Projects', href: '/teams', icon: Rocket },
    { label: 'Account Settings', href: '/dashboard/settings', icon: Settings },
  ];

  const isStaff = isStaffRole(context.profile.role);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      notifyAuthSessionUpdated();
      router.push('/login');
      router.refresh();
    }
  };

  return (
    <div className="relative min-h-[82vh] overflow-x-clip border-b border-[var(--glass-stroke)]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-28 right-1/4 h-96 w-96 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-75" />
        <div className="absolute bottom-0 left-1/4 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-65" />
      </div>
      {/* Branch Context Strip */}
      <div className="relative border-b border-[var(--glass-stroke)] bg-[var(--glass-nav-bg)] backdrop-blur-[var(--glass-blur-nav)]">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:gap-4 sm:px-8 sm:py-4 lg:px-12">
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-2.5">
            <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.12em] uppercase text-[var(--accent)] sm:tracking-[0.14em]">
              Verified Branch Context
            </span>
            <span className="min-w-0 break-words text-xs font-medium text-[var(--text-primary)]">
              {context.college.shortName} · {context.branch.name} · {context.semester.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/upload"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-4 text-xs font-semibold text-[var(--accent-foreground)] shadow-[0_6px_16px_-6px_var(--accent-glow)] transition-all hover:-translate-y-0.5"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Quick Upload</span>
            </Link>
            <Link
              href="/ai-assistant"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 text-xs font-medium text-[var(--text-primary)] transition-all hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>AI Assistant</span>
            </Link>
            <button
              type="button"
              disabled={signingOut}
              onClick={handleLogout}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/8 px-3.5 text-xs font-medium text-red-700 transition-all hover:border-red-500/50 hover:bg-red-500/15 dark:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="mx-auto grid max-w-[1380px] grid-cols-1 gap-5 px-4 py-5 sm:gap-8 sm:px-8 sm:py-8 lg:grid-cols-12 lg:px-12 lg:py-10">
        {/* Compact Horizontal Scroll Navigation (Mobile & Tablet) */}
        <nav
          aria-label="Dashboard Quick Navigation"
          className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden"
        >
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/dashboard'
                ? pathname === '/dashboard'
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-medium transition-colors',
                  active
                    ? 'border-[var(--glass-stroke-accent)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-[var(--glass-highlight)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          {isStaff && (
            <Link
              href="/moderator"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-medium text-[var(--accent)]"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Moderation</span>
            </Link>
          )}
        </nav>

        {/* Sidebar Navigation (Desktop) */}
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="liquid-panel p-5 lg:sticky lg:top-24">
            <div className="flex items-center gap-3 border-b border-[var(--glass-stroke)] pb-4">
              <UserAvatar
                name={context.profile.fullName}
                avatarUrl={context.profile.avatarUrl}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--text-muted)]">
                  Student Account
                </p>
                <p className="mt-0.5 truncate font-serif text-lg font-medium text-[var(--text-primary)]">
                  {context.profile.fullName}
                </p>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  Year {context.profile.academicYear} · {context.branch.shortName}
                </p>
              </div>
            </div>

            <nav aria-label="Dashboard Navigation" className="mt-4 space-y-1">
              {navLinks.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/dashboard'
                    ? pathname === '/dashboard'
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition-all duration-200',
                      active
                        ? 'border-[var(--glass-stroke-accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glass-highlight),0_0_20px_-6px_var(--accent-glow)]'
                        : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Icon
                      className={cn('h-4 w-4 shrink-0', active ? 'text-[var(--accent)]' : '')}
                      aria-hidden="true"
                    />
                    <span className="flex-1">{item.label}</span>
                    {active && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                        aria-hidden="true"
                      />
                    )}
                  </Link>
                );
              })}

              <Link
                href="/resources"
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-surface-strong)] hover:text-[var(--text-primary)]"
              >
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Resource Library</span>
              </Link>

              <Link
                href="/community"
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-surface-strong)] hover:text-[var(--text-primary)]"
              >
                <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Student Community</span>
              </Link>

              <Link
                href="/contributors"
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-surface-strong)] hover:text-[var(--text-primary)]"
              >
                <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Contributors Leaderboard</span>
              </Link>

              {isStaff && (
                <Link
                  href="/moderator"
                  className="flex items-center gap-2.5 border-t border-[var(--glass-stroke)] px-3 pt-3 pb-2.5 text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Moderation Queue</span>
                </Link>
              )}
            </nav>
          </div>
        </aside>

        {/* Active Dashboard View */}
        <div className="min-w-0 lg:col-span-9">{children}</div>
      </div>
    </div>
  );
}
