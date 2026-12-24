'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  BadgeCheck,
  Bookmark,
  ChevronDown,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react';
import { notifyAuthSessionUpdated } from '@/lib/auth-events';
import { CompactThemeModeSwitch } from '@/components/theme/CompactThemeModeSwitch';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { IdentityBadge } from '@/components/ui/IdentityBadge';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/types/auth';

export interface NavUserSummary {
  id: string;
  fullName: string;
  email?: string;
  avatarUrl?: string | null;
  role?: UserRole;
  isVerifiedSuperAdmin?: boolean;
  isCollegeRep?: boolean;
  repCollegeName?: string;
  repBranchName?: string | null;
  dashboardPath: string;
  profilePath?: string;
  collegeName?: string;
  collegeShortName?: string;
  branchName?: string;
  semesterLabel?: string;
}

interface ProfileAvatarMenuProps {
  user: NavUserSummary;
  needsOnboarding?: boolean;
  onLoggedOut?: () => void;
}

export function ProfileAvatarMenu({
  user,
  needsOnboarding = false,
  onLoggedOut,
}: ProfileAvatarMenuProps) {
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimer = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const handleMouseEnter = () => {
    clearHoverTimer();
    setOpen(true);
  };

  const handleMouseLeave = () => {
    clearHoverTimer();
    closeTimeoutRef.current = setTimeout(() => {
      setOpen(false);
    }, 180);
  };

  useEffect(() => {
    return () => clearHoverTimer();
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setOpen(false);
      setSigningOut(false);
      onLoggedOut?.();
      notifyAuthSessionUpdated();
      router.push('/login');
      router.refresh();
    }
  };

  const isAdmin = user.role === 'admin' || user.role === 'super_admin';
  const dashboardHref = user.dashboardPath || '/dashboard';
  const includePrimaryDashboard = !isAdmin || dashboardHref !== '/admin';

  const menuLinks = needsOnboarding
    ? [
        { id: 'onboarding', label: 'Complete Profile Setup', href: '/onboarding', icon: User },
      ]
    : [
        { id: 'profile', label: 'My Profile', href: user.profilePath || '/profile', icon: User },
        ...(includePrimaryDashboard
          ? [{ id: 'dashboard', label: 'Dashboard', href: dashboardHref, icon: LayoutDashboard }]
          : []),
        ...(user.isCollegeRep
          ? [{ id: 'rep-dashboard', label: 'Rep Dashboard', href: '/rep', icon: BadgeCheck }]
          : []),
        ...(isAdmin
          ? [{ id: 'admin-dashboard', label: 'Admin Dashboard', href: '/admin', icon: ShieldCheck }]
          : []),
        { id: 'settings', label: 'Account Settings', href: '/dashboard/settings', icon: Settings },
        { id: 'uploads', label: 'My Uploads', href: '/dashboard/uploads', icon: FileCheck2 },
        { id: 'bookmarks', label: 'My Bookmarks', href: '/dashboard/bookmarks', icon: Bookmark },
      ];

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.fullName}`}
        className={cn(
          'group inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-1 pr-1.5 shadow-[var(--glass-highlight),0_6px_18px_-8px_rgba(16,27,53,0.16)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] hover:border-[var(--accent-border)] hover:shadow-[var(--glass-highlight),var(--glass-shadow-hover)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:gap-2 sm:pr-2.5',
          open && 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]',
        )}
      >
        <span className="relative transition-transform duration-200 group-hover:scale-105">
          <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="sm" />
          {needsOnboarding && (
            <span
              className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--glass-surface-strong)] bg-amber-500"
              aria-hidden="true"
            />
          )}
        </span>
        <span className="hidden max-w-[120px] truncate text-xs font-medium text-[var(--text-primary)] lg:inline">
          {user.fullName.split(' ')[0] || user.fullName}
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 text-[var(--text-secondary)] transition-transform duration-200',
            open && 'rotate-180 text-[var(--accent)]',
          )}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label="Profile options"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.95 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="liquid-glass-strong fixed inset-x-3 top-[max(4.75rem,calc(env(safe-area-inset-top)+4.25rem))] z-50 origin-top rounded-2xl border-[var(--glass-stroke-accent)] shadow-[var(--glass-highlight),var(--glass-shadow-hover)] sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-3 sm:w-[290px] sm:origin-top-right"
          >
            {/* Identity Card */}
            <div className="rounded-t-2xl border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4">
              <div className="flex items-center gap-3">
                <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-sm font-semibold text-[var(--text-primary)]">
                    <span className="truncate">{user.fullName}</span>
                    <IdentityBadge
                      isSuperAdmin={user.isVerifiedSuperAdmin}
                      isCollegeRep={user.isCollegeRep}
                      size="xs"
                    />
                  </p>
                  {user.email && (
                    <p className="truncate text-[11px] text-[var(--text-secondary)]">
                      {user.email}
                    </p>
                  )}
                  {(user.collegeShortName || user.collegeName) && (
                    <p className="mt-1 truncate font-mono text-[10px] tracking-wide text-[var(--accent)]">
                      {user.collegeShortName || user.collegeName}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Menu Items */}
            <div className="p-2">
              {menuLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)] focus-visible:bg-[var(--bg-subtle)] focus-visible:outline-none"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            {/* Compact Theme Switcher for mobile viewports */}
            <div className="border-t border-[var(--glass-stroke)] p-2 xl:hidden">
              <p className="mb-1.5 px-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Theme
              </p>
              <CompactThemeModeSwitch />
            </div>

            {/* Logout */}
            <div className="border-t border-[var(--border-default)] p-2">
              <button
                type="button"
                role="menuitem"
                disabled={signingOut}
                onClick={() => void handleLogout()}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 focus-visible:bg-red-500/10 focus-visible:outline-none disabled:opacity-60 dark:text-red-400"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{signingOut ? 'Signing out...' : 'Logout'}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
