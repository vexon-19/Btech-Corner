import React from 'react';
import { Award, BookOpenCheck, Crown, HeartHandshake } from 'lucide-react';
import { BADGE_BY_SLUG } from '@/data/contributor-badges';
import type { ContributorBadgeSlug } from '@/types/community';
import { cn } from '@/lib/utils';

const BADGE_STYLE: Record<
  ContributorBadgeSlug,
  { icon: typeof Award; classes: string }
> = {
  'first-contributor': {
    icon: Award,
    classes:
      'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-400/35 dark:bg-sky-400/12 dark:text-sky-300',
  },
  'knowledge-sharer': {
    icon: BookOpenCheck,
    classes:
      'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
  },
  'community-helper': {
    icon: HeartHandshake,
    classes:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/12 dark:text-emerald-300',
  },
  'top-contributor': {
    icon: Crown,
    classes:
      'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:border-amber-400/40 dark:bg-amber-400/14 dark:text-amber-300',
  },
};

export function ContributorBadgePill({
  slug,
  compact = false,
}: {
  slug: ContributorBadgeSlug;
  compact?: boolean;
}) {
  const def = BADGE_BY_SLUG[slug];
  const cfg = BADGE_STYLE[slug];
  if (!def || !cfg) return null;
  const Icon = cfg.icon;

  return (
    <span
      title={`${def.name} — ${def.criterion}`}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-mono uppercase tracking-[0.1em]',
        compact ? 'px-2.5 py-0.5 text-[10px]' : 'px-3 py-1 text-[10px] font-semibold',
        cfg.classes,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{def.name}</span>
    </span>
  );
}
