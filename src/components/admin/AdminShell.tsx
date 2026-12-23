'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  Award,
  BadgeCheck,
  BarChart3,
  BookOpen,
  Bug,
  Building2,
  Calendar,
  ChevronDown,
  Crown,
  FileWarning,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Rocket,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { notifyAuthSessionUpdated } from '@/lib/auth-events';
import { EDITORIAL_EASE } from '@/components/ui/MotionPrimitives';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { cn } from '@/lib/utils';
import type { AuthenticatedContext } from '@/types/auth';

const ADMIN_NAV_GROUPS: {
  id: string;
  label: string;
  items: { label: string; href: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    id: 'core',
    label: 'Core',
    items: [
      { label: 'Overview', href: '/admin', icon: LayoutDashboard },
      { label: 'Analytics', href: '/admin/analytics', icon: BarChart3 },
      { label: 'Announcements', href: '/admin/announcements', icon: Megaphone },
      { label: 'SHREE AI', href: '/admin/shree', icon: Sparkles },
    ],
  },
  {
    id: 'people',
    label: 'People & Campuses',
    items: [
      { label: 'Students', href: '/admin/students', icon: Users },
      { label: 'Colleges', href: '/admin/colleges', icon: Building2 },
      { label: 'Academic Branches', href: '/admin/branches', icon: GitBranch },
      { label: 'College Reps', href: '/admin/representatives', icon: BadgeCheck },
      { label: 'Verifications', href: '/admin/verifications', icon: ShieldCheck },
      { label: 'Contributors', href: '/admin/contributors', icon: Award },
    ],
  },
  {
    id: 'moderation',
    label: 'Content & Moderation',
    items: [
      { label: 'Resources', href: '/admin/resources', icon: BookOpen },
      { label: 'Community', href: '/admin/community', icon: MessageSquare },
      { label: 'Teams & Projects', href: '/admin/teams', icon: Rocket },
      { label: 'Events & Opps', href: '/admin/events', icon: Calendar },
      { label: 'Reports Center', href: '/admin/reports', icon: FileWarning },
      { label: 'Bug Reports', href: '/admin/bug-reports', icon: Bug },
    ],
  },
  {
    id: 'system',
    label: 'Security & System',
    items: [
      { label: 'Security Center', href: '/admin/security', icon: ShieldAlert },
      { label: 'Audit Logs', href: '/admin/audit-logs', icon: ScrollText },
      { label: 'Settings & Roles', href: '/admin/settings', icon: Settings },
    ],
  },
];

const ADMIN_NAV_ITEMS = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

export function AdminShell({
  context,
  children,
}: {
  context: AuthenticatedContext;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const [signingOut, setSigningOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isSuperAdmin = context.profile.role === 'super_admin';

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      notifyAuthSessionUpdated();
      router.push('/admin/login');
      router.refresh();
    }
  };

  const mobileGroupedNav = (
    <>
      <div className="flex items-center gap-3 border-b border-[var(--glass-stroke)] pb-3.5">
        <UserAvatar
          name={context.profile.fullName}
          avatarUrl={context.profile.avatarUrl}
          size="md"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {context.profile.fullName}
          </p>
          <p className="font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--accent)]">
            {isSuperAdmin ? 'Super Admin' : 'Administrator'}
          </p>
        </div>
      </div>

      <nav aria-label="Admin Control Sections" className="mt-3 space-y-2">
        {ADMIN_NAV_GROUPS.map((group) => {
          const containsActive = group.items.some((item) =>
            item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href),
          );
          return (
            <details
              key={group.id}
              open={containsActive || group.id === 'core'}
              className="group overflow-hidden rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)]"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                <span>{group.label}</span>
                <ChevronDown
                  className="h-3.5 w-3.5 text-[var(--text-muted)] transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="space-y-0.5 px-1.5 pb-2">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors',
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--glass-surface-strong)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </details>
          );
        })}
      </nav>
    </>
  );

  const navContent = (
    <>
      <div className="flex items-center gap-3 border-b border-[var(--glass-stroke)] pb-4">
        <UserAvatar
          name={context.profile.fullName}
          avatarUrl={context.profile.avatarUrl}
          size="md"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {context.profile.fullName}
          </p>
          <p className="font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--accent)]">
            {isSuperAdmin ? 'Super Admin' : 'Administrator'}
          </p>
        </div>
      </div>

      <nav aria-label="Admin Control Sections" className="mt-3 space-y-1">
        {ADMIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
                active
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]',
              )}
            >
              {active &&
                (prefersReduced ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl border border-[var(--glass-stroke-accent)] bg-[var(--accent-soft)] shadow-[var(--glass-highlight),0_0_16px_-6px_var(--accent-glow)]"
                  />
                ) : (
                  <motion.span
                    layoutId="admin-nav-active-pill"
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-xl border border-[var(--glass-stroke-accent)] bg-[var(--accent-soft)] shadow-[var(--glass-highlight),0_0_16px_-6px_var(--accent-glow)]"
                  />
                ))}
              <Icon
                className={cn('relative z-10 h-4 w-4 shrink-0', active ? 'text-[var(--accent)]' : '')}
                aria-hidden="true"
              />
              <span className="relative z-10 flex-1 truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );

  return (
    <div className="relative min-h-[84vh] overflow-x-clip border-b border-[var(--glass-stroke)]">
      {/* Top Admin Status Strip */}
      <div className="relative border-b border-[var(--glass-stroke)] bg-[var(--glass-nav-bg)] backdrop-blur-[var(--glass-blur-nav)]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-3 py-3 sm:gap-3 sm:px-8 sm:py-3.5 lg:px-10">
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-2.5">
            <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.12em] uppercase text-[var(--accent)] sm:tracking-[0.14em]">
              {isSuperAdmin ? (
                <Crown className="h-3 w-3" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{isSuperAdmin ? 'Super Admin Control Center' : 'Administrator Workspace'}</span>
            </span>
            <span className="hidden items-center gap-1.5 text-xs text-[var(--text-secondary)] sm:inline-flex">
              <Activity className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              <span>RLS &amp; Audit Enforcement Active</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
            >
              Student Portal
            </Link>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleLogout()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-500/15 disabled:opacity-60 dark:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="admin-mobile-sidebar"
              aria-label={mobileMenuOpen ? 'Close admin sections' : 'Open admin sections'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] text-[var(--text-primary)] transition-transform active:scale-95 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Animated Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              aria-hidden="true"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 z-40 bg-slate-950/30 backdrop-blur-xs lg:hidden"
            />
            <motion.aside
              id="admin-mobile-sidebar"
              role="dialog"
              aria-modal="true"
              aria-label="Admin sections"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -24 }}
              transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
              className="liquid-panel-strong fixed top-[max(0.75rem,env(safe-area-inset-top))] bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] z-50 w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain p-4 lg:hidden"
            >
              <div className="mb-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close admin sidebar"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--glass-stroke)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {mobileGroupedNav}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Grid */}
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-5 px-3 py-5 sm:gap-6 sm:px-8 sm:py-6 lg:grid-cols-12 lg:gap-8 lg:px-10 lg:py-8">
        <aside className="hidden lg:col-span-3 lg:block xl:col-span-2">
          <div className="liquid-panel p-4 lg:sticky lg:top-24">{navContent}</div>
        </aside>

        <motion.div
          key={pathname}
          initial={prefersReduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
          className="min-w-0 lg:col-span-9 xl:col-span-10"
        >
          {children}
        </motion.div>
      </div>
    </div>
  );
}
