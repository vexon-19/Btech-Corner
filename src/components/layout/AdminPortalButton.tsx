'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { AUTH_SESSION_UPDATED_EVENT } from '@/lib/auth-events';
import { isAdminRole } from '@/lib/roles';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/types/auth';

interface AuthMeSummary {
  isAuthenticated?: boolean;
  user?: {
    role?: UserRole;
  };
}

interface AdminPortalButtonProps {
  variant?: 'footer' | 'navbar' | 'mobile';
  /** Optional known admin state passed from SiteHeader to avoid duplicate /api/auth/me calls. */
  knownIsAdmin?: boolean;
  onNavigate?: () => void;
  className?: string;
}

export function AdminPortalButton({
  variant = 'footer',
  knownIsAdmin,
  onNavigate,
  className,
}: AdminPortalButtonProps) {
  const [resolvedIsAdmin, setResolvedIsAdmin] = useState(false);

  useEffect(() => {
    if (knownIsAdmin !== undefined) return;
    let active = true;

    const checkRole = () => {
      fetch('/api/auth/me', { cache: 'no-store' })
        .then(async (res) => {
          if (!active || !res.ok) return;
          const data = (await res.json()) as AuthMeSummary;
          if (active) {
            setResolvedIsAdmin(Boolean(data.isAuthenticated && isAdminRole(data.user?.role)));
          }
        })
        .catch(() => {
          // Keep default /admin/login destination on network fallback
        });
    };

    checkRole();
    window.addEventListener(AUTH_SESSION_UPDATED_EVENT, checkRole);
    return () => {
      active = false;
      window.removeEventListener(AUTH_SESSION_UPDATED_EVENT, checkRole);
    };
  }, [knownIsAdmin]);

  const isAdmin = knownIsAdmin !== undefined ? knownIsAdmin : resolvedIsAdmin;
  const href = isAdmin ? '/admin' : '/admin/login';

  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-label={isAdmin ? 'Open Admin Control Center' : 'Admin Portal Login'}
      title={isAdmin ? 'Open Admin Control Center' : 'Admin Portal'}
      className={cn(
        'group inline-flex items-center gap-2 rounded-full border border-[var(--glass-stroke-accent)] bg-[var(--glass-surface-strong)] font-medium text-[var(--text-primary)] shadow-[var(--glass-highlight),0_6px_18px_-8px_rgba(16,27,53,0.16)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] hover:shadow-[var(--glass-highlight),var(--glass-shadow-hover)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        variant === 'navbar' && 'h-9 px-3.5 text-xs',
        variant === 'footer' && 'px-4 py-2 text-xs',
        variant === 'mobile' && 'w-full justify-center py-3 text-sm',
        className,
      )}
    >
      <ShieldCheck
        className="h-3.5 w-3.5 shrink-0 text-[var(--accent)] transition-transform duration-200 group-hover:scale-110"
        aria-hidden="true"
      />
      <span>Admin</span>
    </Link>
  );
}
