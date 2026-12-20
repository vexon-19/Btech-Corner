import { isStaffRole } from '@/lib/roles';
import type { ShreeLiveContextData } from '@/lib/shree/live-context';
import type { ShreeRetrievedKnowledgeItem } from '@/lib/shree/retrieval';
import type { AuthenticatedContext } from '@/types/auth';
import type { ShreePageContext, ShreeSuggestedAction } from '@/types/shree';

const STATIC_SAFE_ROUTE_PREFIXES = new Set([
  '/',
  '/about',
  '/resources',
  '/study-hub',
  '/teams',
  '/community',
  '/colleges',
  '/events',
  '/opportunities',
  '/notifications',
  '/contributors',
  '/founder',
  '/contact',
  '/report-bug',
  '/ai-assistant',
  '/login',
  '/register',
  '/onboarding',
  '/forgot-password',
  '/dashboard',
  '/dashboard/verification',
  '/dashboard/upload',
  '/dashboard/uploads',
  '/dashboard/bookmarks',
  '/dashboard/peers',
  '/dashboard/settings',
  '/profile',
]);

const DYNAMIC_SAFE_ROUTE_REGEX =
  /^\/(resources|community|contributors|colleges|u|teams|teams\/projects|teams\/join)\/[a-zA-Z0-9@_.-]+$/i;

export function isAllowedShreeNavigationHref(
  href: string,
  authCtx: AuthenticatedContext | null,
): boolean {
  if (!href.startsWith('/') || href.startsWith('//')) {
    return false;
  }

  // Never generate admin portal actions for non-admins or inside SHREE student flow
  if (href.startsWith('/admin')) {
    return false;
  }

  if (href === '/moderator') {
    return Boolean(authCtx && isStaffRole(authCtx.profile.role));
  }

  const basePath = href.split('?')[0] ?? href;
  return STATIC_SAFE_ROUTE_PREFIXES.has(basePath) || DYNAMIC_SAFE_ROUTE_REGEX.test(basePath);
}

function pushUniqueNav(
  actions: ShreeSuggestedAction[],
  authCtx: AuthenticatedContext | null,
  pageContext: ShreePageContext | null | undefined,
  candidate: { id: string; label: string; description?: string; href: string },
): void {
  if (actions.length >= 3) return;
  if (!isAllowedShreeNavigationHref(candidate.href, authCtx)) return;
  if (pageContext?.pathname === candidate.href) return;
  if (actions.some((a) => a.kind === 'navigate' && a.href === candidate.href)) return;

  actions.push({
    id: candidate.id,
    kind: 'navigate',
    label: candidate.label,
    description: candidate.description,
    href: candidate.href,
  });
}

export function planShreeActions(params: {
  latestUserMessage: string;
  authCtx: AuthenticatedContext | null;
  pageContext?: ShreePageContext | null;
  retrievedDocs: ShreeRetrievedKnowledgeItem[];
  liveContext: ShreeLiveContextData;
}): ShreeSuggestedAction[] {
  const { latestUserMessage, authCtx, pageContext, retrievedDocs, liveContext } = params;
  const lower = latestUserMessage.toLowerCase();
  const actions: ShreeSuggestedAction[] = [];

  // 1. Confirmed state-mutating helper: Bookmarking an approved resource ONLY after user click confirmation
  const bookmarkTarget = liveContext.focusedResource ?? (liveContext.matchedResources.length === 1 ? liveContext.matchedResources[0] : null);
  if (
    authCtx &&
    bookmarkTarget &&
    /\b(bookmark|save this|save it|save note|save resource|bookmark this)\b/i.test(lower)
  ) {
    actions.push({
      id: `confirm-bookmark-${bookmarkTarget.id}`,
      kind: 'bookmark_resource',
      label: `Confirm: Bookmark "${bookmarkTarget.title.slice(0, 36)}"`,
      description: 'Saves this approved resource to your /dashboard/bookmarks list.',
      resourceId: bookmarkTarget.id,
      requiresConfirmation: true,
    });
  }

  // 2. Auth gate shortcuts when guest hits protected workflows
  if (
    !authCtx &&
    (liveContext.authGates.resourcesRequiresSignIn ||
      liveContext.authGates.uploadStatusRequiresSignIn ||
      liveContext.authGates.communityRequiresSignIn ||
      liveContext.authGates.announcementsRequiresSignIn ||
      /\b(upload|bookmark|dashboard|profile|settings|post question)\b/.test(lower))
  ) {
    pushUniqueNav(actions, authCtx, pageContext, {
      id: 'nav-login',
      label: 'Sign In to BTech Corner',
      href: liveContext.authGates.resourcesRequiresSignIn ? '/login?next=/resources' : '/login',
    });
    pushUniqueNav(actions, authCtx, pageContext, {
      id: 'nav-register',
      label: 'Create Student Account',
      href: '/register',
    });
  }

  // 3. Direct intent-matched workflow navigation
  if (/\b(upload|share notes|submit notes|pending|rejected|my upload|dikhai nahi)\b/.test(lower)) {
    if (authCtx) {
      pushUniqueNav(actions, authCtx, pageContext, {
        id: 'nav-my-uploads',
        label: 'Check My Uploads Status',
        href: '/dashboard/uploads',
      });
      pushUniqueNav(actions, authCtx, pageContext, {
        id: 'nav-upload',
        label: 'Open Upload Form',
        href: '/dashboard/upload',
      });
    }
  }

  if (/\b(community|ask question|discussion|doubt|study group|resource request)\b/.test(lower)) {
    pushUniqueNav(actions, authCtx, pageContext, {
      id: 'nav-community',
      label: 'Open Community Hub',
      href: '/community',
    });
  }

  if (/\b(notes|pyq|pyqs|previous year|practical|resource|search|library)\b/.test(lower)) {
    pushUniqueNav(actions, authCtx, pageContext, {
      id: 'nav-resources',
      label: 'Open Resource Library',
      href: '/resources',
    });
  }

  if (/\b(contributor|contributors|leaderboard|badge|badges|who uploaded)\b/.test(lower)) {
    if (liveContext.focusedContributor) {
      pushUniqueNav(actions, authCtx, pageContext, {
        id: 'nav-focused-contributor',
        label: `View ${liveContext.focusedContributor.fullName.split(' ')[0]}'s Profile`,
        href: `/contributors/${liveContext.focusedContributor.userId}`,
      });
    } else if (liveContext.contributors[0]) {
      pushUniqueNav(actions, authCtx, pageContext, {
        id: 'nav-top-contributor',
        label: `View ${liveContext.contributors[0].fullName.split(' ')[0]}'s Profile`,
        href: `/contributors/${liveContext.contributors[0].userId}`,
      });
    }
    pushUniqueNav(actions, authCtx, pageContext, {
      id: 'nav-contributors',
      label: 'View Contributors Leaderboard',
      href: '/contributors',
    });
  }

  if (/\b(profile|avatar|photo|theme|dark|accent|settings|visibility|privacy)\b/.test(lower)) {
    if (authCtx) {
      pushUniqueNav(actions, authCtx, pageContext, {
        id: 'nav-settings',
        label: 'Open Account Settings',
        href: '/dashboard/settings',
      });
      pushUniqueNav(actions, authCtx, pageContext, {
        id: 'nav-profile',
        label: 'Open My Profile',
        href: '/profile',
      });
    }
  }

  if (/\b(forgot|reset password)\b/.test(lower)) {
    pushUniqueNav(actions, authCtx, pageContext, {
      id: 'nav-forgot',
      label: 'Reset Password',
      href: '/forgot-password',
    });
  }

  if (/\b(founder|shivanshu)\b/.test(lower)) {
    pushUniqueNav(actions, authCtx, pageContext, {
      id: 'nav-founder',
      label: 'Meet the Founder',
      href: '/founder',
    });
  }

  if (/\b(bug|broken|glitch|crash|error report|report bug)\b/.test(lower)) {
    pushUniqueNav(actions, authCtx, pageContext, {
      id: 'nav-report-bug',
      label: 'Report a Platform Bug',
      href: '/report-bug',
    });
  }

  // 4. Fallback route from highest-scoring knowledge doc if still room
  if (actions.length === 0 && retrievedDocs[0]) {
    const primaryRoute = retrievedDocs[0].routes[0];
    if (primaryRoute && !primaryRoute.includes('[')) {
      pushUniqueNav(actions, authCtx, pageContext, {
        id: `nav-doc-${retrievedDocs[0].docId}`,
        label: `Open ${retrievedDocs[0].docTitle.split('—')[0].trim().slice(0, 32)}`,
        href: primaryRoute,
      });
    }
  }

  return actions.slice(0, 3);
}
