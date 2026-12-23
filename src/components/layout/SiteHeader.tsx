'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  Bookmark,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  User,
  X,
} from 'lucide-react';
import { AUTH_NAV_ITEMS, PRIMARY_NAV_ITEMS } from '@/config/site';
import { AUTH_SESSION_UPDATED_EVENT, notifyAuthSessionUpdated } from '@/lib/auth-events';
import { fetchClientAuthMe, invalidateClientAuthMe } from '@/lib/client-auth-me';
import { NavbarLogoMark } from '@/components/brand/NavbarLogoMark';
import { GlassNavbar } from '@/components/ui/GlassSurface';
import { ProfileAvatarMenu, type NavUserSummary } from '@/components/layout/ProfileAvatarMenu';
import { NotificationBell } from '@/components/layout/NotificationBell';
import { ThemeCustomizer } from '@/components/theme/ThemeCustomizer';
import { LiquidButton, LiquidLinkButton } from '@/components/ui/LiquidButton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { cn } from '@/lib/utils';

interface HeaderSessionSummary {
  isAuthenticated: boolean;
  needsOnboarding?: boolean;
  user?: NavUserSummary;
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [openForPathname, setOpenForPathname] = useState<string | null>(null);
  const [session, setSession] = useState<HeaderSessionSummary>({ isAuthenticated: false });
  const [sessionChecked, setSessionChecked] = useState(false);

  const mobileOpen = openForPathname === pathname;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLoggedOut = useCallback(() => {
    invalidateClientAuthMe();
    setSession({ isAuthenticated: false });
  }, []);

  useEffect(() => {
    let active = true;
    let lastCheckedAt = 0;

    const loadSession = (force = false) => {
      const now = Date.now();
      if (!force && now - lastCheckedAt < 30_000) return;
      lastCheckedAt = now;
      if (force) invalidateClientAuthMe();
      void fetchClientAuthMe({ force })
        .then((json) => {
          if (active && json) setSession(json);
        })
        .finally(() => {
          if (active) setSessionChecked(true);
        });
    };

    const handleSessionEvent = () => loadSession(true);
    const handleFocus = () => loadSession(false);

    loadSession(false);
    window.addEventListener(AUTH_SESSION_UPDATED_EVENT, handleSessionEvent);
    window.addEventListener('focus', handleFocus);

    return () => {
      active = false;
      window.removeEventListener(AUTH_SESSION_UPDATED_EVENT, handleSessionEvent);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenForPathname(null);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  return (
    <>
      <header className="sticky top-[max(0.5rem,env(safe-area-inset-top))] z-40 w-full px-2.5 sm:top-3 sm:px-6 lg:px-8">
        <GlassNavbar
          scrolled={scrolled}
          className="mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6"
        >
          <NavbarLogoMark priority />

          {/* Desktop Navigation */}
          <nav aria-label="Primary Navigation" className="hidden items-center justify-center gap-1 xl:flex 2xl:gap-1.5">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active =
                item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-medium tracking-wide transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] 2xl:px-3.5',
                    active
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <span className="relative z-10">{item.label}</span>
                  {active &&
                    (prefersReduced ? (
                      <span className="absolute inset-0 rounded-full border border-[var(--glass-stroke-accent)] bg-[var(--accent-soft)] shadow-[0_0_20px_-6px_var(--accent-glow)]" />
                    ) : (
                      <motion.span
                        layoutId="liquid-nav-pill"
                        className="absolute inset-0 rounded-full border border-[var(--glass-stroke-accent)] bg-[var(--accent-soft)] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_0_20px_-6px_var(--accent-glow)]"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      />
                    ))}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeCustomizer />

            {session.isAuthenticated && session.user ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <NotificationBell />
                <ProfileAvatarMenu
                  user={session.user}
                  needsOnboarding={session.needsOnboarding}
                  onLoggedOut={handleLoggedOut}
                />
              </div>
            ) : !sessionChecked ? (
              <div
                aria-hidden="true"
                className="hidden h-9 w-[200px] animate-pulse rounded-full bg-[var(--bg-subtle)] md:block"
              />
            ) : (
              <div className="hidden items-center gap-2 md:flex">
                {AUTH_NAV_ITEMS.map((item) =>
                  item.group === 'auth' ? (
                    <LiquidLinkButton
                      key={item.href}
                      href={item.href}
                      variant="ghost"
                      size="sm"
                      className="rounded-full px-4 text-[13px]"
                    >
                      {item.label}
                    </LiquidLinkButton>
                  ) : (
                    <LiquidLinkButton
                      key={item.href}
                      href={item.href}
                      variant="primary"
                      size="sm"
                      className="group rounded-full px-4 text-[13px]"
                    >
                      <span>{item.label}</span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </LiquidLinkButton>
                  ),
                )}
              </div>
            )}

            <LiquidButton
              variant="icon"
              size="md"
              onClick={() => setOpenForPathname(mobileOpen ? null : pathname)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation-drawer"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="xl:hidden"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </LiquidButton>
          </div>
        </GlassNavbar>
      </header>

      {/* Mobile & Tablet Liquid Glass Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              aria-hidden="true"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setOpenForPathname(null)}
              className="fixed inset-0 z-40 bg-slate-950/20 backdrop-blur-xs xl:hidden"
            />
            <motion.div
              id="mobile-navigation-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Site navigation"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, x: 24, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 24, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="liquid-panel-strong fixed inset-x-2.5 top-[max(4.75rem,calc(env(safe-area-inset-top)+4.25rem))] bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 overflow-y-auto overscroll-contain rounded-3xl border-[var(--glass-stroke-accent)] p-4 sm:inset-x-3 sm:top-22 sm:p-6 xl:hidden"
            >
              <div className="mx-auto flex max-w-2xl flex-col justify-between gap-6 sm:gap-8">
                <nav aria-label="Mobile Navigation" className="space-y-1.5">
                  {PRIMARY_NAV_ITEMS.map((item, idx) => {
                    const active =
                      item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
                    return (
                      <motion.div
                        key={item.href}
                        initial={prefersReduced ? false : { opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, delay: prefersReduced ? 0 : idx * 0.025 }}
                      >
                        <Link
                          href={item.href}
                          onClick={() => setOpenForPathname(null)}
                          className={cn(
                            'group flex items-center justify-between rounded-2xl px-3 py-3 transition-all active:scale-[0.99] sm:px-4 sm:py-3.5',
                            active
                              ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)]'
                              : 'hover:bg-[var(--glass-surface-subtle)]',
                          )}
                        >
                          <div className="flex min-w-0 items-baseline gap-3 sm:gap-4">
                            <span className="shrink-0 font-mono text-xs text-[var(--accent)]">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span
                              className={cn(
                                'truncate font-serif text-lg transition-colors sm:text-xl',
                                active
                                  ? 'font-medium text-[var(--accent)]'
                                  : 'text-[var(--text-primary)] group-hover:text-[var(--accent)]',
                              )}
                            >
                              {item.label}
                            </span>
                          </div>
                          <ArrowUpRight
                            className="h-4 w-4 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)]"
                            aria-hidden="true"
                          />
                        </Link>
                      </motion.div>
                    );
                  })}
                </nav>

              {session.isAuthenticated && session.user ? (
                <div className="space-y-4 border-t border-[var(--border-default)] pt-6">
                  <div className="flex items-center gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface)] p-4">
                    <UserAvatar
                      name={session.user.fullName}
                      avatarUrl={session.user.avatarUrl}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {session.user.fullName}
                      </p>
                      {session.user.email && (
                        <p className="truncate text-xs text-[var(--text-secondary)]">
                          {session.user.email}
                        </p>
                      )}
                      {(session.user.collegeShortName || session.user.collegeName) && (
                        <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--accent)]">
                          {session.user.collegeShortName || session.user.collegeName}
                        </p>
                      )}
                    </div>
                  </div>

                  {session.needsOnboarding ? (
                    <LiquidLinkButton
                      href="/onboarding"
                      variant="primary"
                      size="lg"
                      onClick={() => setOpenForPathname(null)}
                      className="w-full"
                    >
                      <User className="h-4 w-4" aria-hidden="true" />
                      <span>Complete Profile Setup</span>
                    </LiquidLinkButton>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
                      <LiquidLinkButton
                        href="/profile"
                        variant="primary"
                        size="md"
                        onClick={() => setOpenForPathname(null)}
                      >
                        <User className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>My Profile</span>
                      </LiquidLinkButton>
                      {(!(
                        session.user.role === 'admin' || session.user.role === 'super_admin'
                      ) ||
                        session.user.dashboardPath !== '/admin') && (
                        <LiquidLinkButton
                          href={session.user.dashboardPath}
                          variant="secondary"
                          size="md"
                          onClick={() => setOpenForPathname(null)}
                        >
                          <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Dashboard</span>
                        </LiquidLinkButton>
                      )}
                      <LiquidLinkButton
                        href="/dashboard/settings"
                        variant="secondary"
                        size="md"
                        onClick={() => setOpenForPathname(null)}
                      >
                        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Settings</span>
                      </LiquidLinkButton>
                      <LiquidLinkButton
                        href="/dashboard/uploads"
                        variant="secondary"
                        size="md"
                        onClick={() => setOpenForPathname(null)}
                      >
                        <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>My Uploads</span>
                      </LiquidLinkButton>
                      <LiquidLinkButton
                        href="/dashboard/bookmarks"
                        variant="secondary"
                        size="md"
                        onClick={() => setOpenForPathname(null)}
                      >
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Bookmarks</span>
                      </LiquidLinkButton>
                      {session.user.isCollegeRep && (
                        <LiquidLinkButton
                          href="/rep"
                          variant="secondary"
                          size="md"
                          onClick={() => setOpenForPathname(null)}
                        >
                          <User className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                          <span>Rep Dashboard</span>
                        </LiquidLinkButton>
                      )}
                      {(session.user.role === 'admin' || session.user.role === 'super_admin') && (
                        <LiquidLinkButton
                          href="/admin"
                          variant="secondary"
                          size="md"
                          onClick={() => setOpenForPathname(null)}
                        >
                          <Settings className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                          <span>Admin Panel</span>
                        </LiquidLinkButton>
                      )}
                      <LiquidButton
                        variant="destructive"
                        size="md"
                        onClick={async () => {
                          await fetch('/api/auth/logout', { method: 'POST' });
                          setSession({ isAuthenticated: false });
                          setOpenForPathname(null);
                          notifyAuthSessionUpdated();
                          router.push('/login');
                          router.refresh();
                        }}
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Logout</span>
                      </LiquidButton>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-default)] pt-6 sm:grid-cols-2">
                  <LiquidLinkButton
                    href="/login"
                    variant="secondary"
                    size="lg"
                    onClick={() => setOpenForPathname(null)}
                  >
                    Login
                  </LiquidLinkButton>
                  <LiquidLinkButton
                    href="/register"
                    variant="primary"
                    size="lg"
                    onClick={() => setOpenForPathname(null)}
                  >
                    <span>Get Started</span>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </LiquidLinkButton>
                </div>
              )}

            </div>
          </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
