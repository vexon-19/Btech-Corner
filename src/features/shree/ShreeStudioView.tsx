'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Code2, Compass, Lock, Sparkles } from 'lucide-react';
import { ShreeBrandLogo } from '@/components/shree/ShreeBrandLogo';
import { ShreeChatPanel } from '@/components/shree/ShreeChatPanel';
import { FadeUp } from '@/components/ui/MotionPrimitives';
import { buildShreePageContext } from '@/lib/shree/page-context';
import type { ShreePublicConfig } from '@/types/shree';

const CAPABILITY_PILLS = [
  {
    icon: BookOpen,
    title: 'Real Resource Finder',
    detail: 'Searches verified approved notes, PYQs, practicals, and assignments directly from BTech Corner.',
  },
  {
    icon: Code2,
    title: 'Engineering & Coding Coach',
    detail: 'Clear English & Hinglish breakdowns for C, C++, Python, Java, DSA, DBMS, OS, CN & Cybersecurity.',
  },
  {
    icon: Compass,
    title: 'Platform Guide',
    detail: 'Walks you through uploads, moderation review status, branch hubs, and community troubleshooting.',
  },
  {
    icon: Lock,
    title: 'Private by Architecture',
    detail: 'Chat history is strictly RLS owner-only; enrollment numbers, emails, and passwords stay isolated.',
  },
];

export function ShreeStudioView({
  initialConfig,
}: {
  initialConfig: ShreePublicConfig;
}) {
  const pathname = usePathname();
  const pageContext = buildShreePageContext(pathname);

  return (
    <section className="relative overflow-hidden py-10 lg:py-14">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Identity & Capabilities */}
          <FadeUp immediate className="min-w-0 space-y-6 lg:col-span-4">
            <div className="liquid-card space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ShreeBrandLogo size="md" showTagline />
                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Official AI
                </span>
              </div>

              <h1 className="font-serif text-2xl leading-tight font-medium text-[var(--text-primary)] sm:text-3xl">
                Meet SHREE — Your Intelligent Study Companion.
              </h1>

              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Built specifically for BTech Corner engineers. Ask concepts in Hinglish or English,
                solve coding problems step by step, generate exam revision bullets, or pull verified
                branch notes cleanly.
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href="/resources"
                  className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
                >
                  Browse Library
                </Link>
                <Link
                  href="/dashboard/upload"
                  className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
                >
                  Upload Notes
                </Link>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              {CAPABILITY_PILLS.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div key={cap.title} className="liquid-panel flex items-start gap-3 p-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{cap.title}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {cap.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </FadeUp>

          {/* Right Live Interactive Chat Workspace */}
          <div className="min-w-0 lg:col-span-8">
            <ShreeChatPanel config={initialConfig} mode="studio" pageContext={pageContext} />
          </div>
        </div>
      </div>
    </section>
  );
}
