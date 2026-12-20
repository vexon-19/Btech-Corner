'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react';
import { LiquidButton, LiquidLinkButton } from '@/components/ui/LiquidButton';
import { PopIn } from '@/components/ui/MotionPrimitives';
import { notifyAuthSessionUpdated } from '@/lib/auth-events';

interface AdminAccessDeniedCardProps {
  userName: string;
  roleLabel: string;
  dashboardHref: string;
}

export function AdminAccessDeniedCard({
  userName,
  roleLabel,
  dashboardHref,
}: AdminAccessDeniedCardProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleSwitchAccount = async () => {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      notifyAuthSessionUpdated();
      router.refresh();
    }
  };

  return (
    <PopIn immediate scale={0.97} className="liquid-card w-full p-7 sm:p-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/35 bg-red-500/12 px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-red-700 dark:text-red-300">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>403 · Access Denied</span>
          </span>
          <h1 className="mt-3 font-serif text-3xl font-medium text-[var(--text-primary)]">
            Administrator Access Required
          </h1>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-red-500/35 bg-red-500/12 text-red-600 dark:text-red-400">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>

      <div
        role="alert"
        className="rounded-2xl border border-red-500/30 bg-red-500/8 p-4 text-xs leading-relaxed text-[var(--text-secondary)]"
      >
        <p className="font-semibold text-[var(--text-primary)]">
          Access Denied for {userName} ({roleLabel})
        </p>
        <p className="mt-1.5">
          Your current BTech Corner account does not have administrator privileges to access the
          Admin Control Center. Server-side authentication and Row Level Security prevent non-admin
          accounts from entering `/admin`.
        </p>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <LiquidLinkButton href={dashboardHref} variant="primary" size="md" className="rounded-full">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Return to My Workspace</span>
        </LiquidLinkButton>

        <LiquidButton
          type="button"
          variant="secondary"
          size="md"
          loading={signingOut}
          onClick={() => void handleSwitchAccount()}
          className="rounded-full"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign Out &amp; Switch Account</span>
        </LiquidButton>
      </div>
    </PopIn>
  );
}
