import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Home, WifiOff } from 'lucide-react';
import { OfflineRetryButton } from '@/components/pwa/OfflineRetryButton';

export const metadata: Metadata = {
  title: 'Offline',
  description: 'You are currently offline. Reconnect to continue using BTech Corner.',
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center px-4 py-16">
      <div className="liquid-panel-strong w-full space-y-6 rounded-3xl p-7 text-center sm:p-9">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--glass-stroke)] bg-white p-2 shadow-sm">
          <Image
            src="/images/btech-corner-mark.png"
            alt="BTech Corner"
            width={48}
            height={48}
            className="h-12 w-12 object-contain"
          />
        </div>

        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <WifiOff className="h-3 w-3" aria-hidden="true" />
            <span>No Internet Connection</span>
          </p>
          <h1 className="font-serif text-3xl font-normal text-[var(--text-primary)]">
            You&apos;re currently offline
          </h1>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            For your privacy and security, student accounts, Study Hub files, admin data, and SHREE
            AI conversations are never cached offline. Reconnect to resume where you left off.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <OfflineRetryButton />
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface)] px-5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)]"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
