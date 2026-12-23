import { CONTRIBUTOR_BADGES } from '@/data/categories';
import type { ContributorBadgeSlug, EarnedContributorBadge } from '@/types/community';

export const BADGE_BY_SLUG: Record<ContributorBadgeSlug, EarnedContributorBadge> = {
  'first-contributor': {
    slug: 'first-contributor',
    ...CONTRIBUTOR_BADGES[0],
  },
  'knowledge-sharer': {
    slug: 'knowledge-sharer',
    ...CONTRIBUTOR_BADGES[1],
  },
  'community-helper': {
    slug: 'community-helper',
    ...CONTRIBUTOR_BADGES[2],
  },
  'top-contributor': {
    slug: 'top-contributor',
    ...CONTRIBUTOR_BADGES[3],
  },
};
