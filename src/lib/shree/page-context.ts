import type { ShreePageContext, ShreePageSection } from '@/types/shree';

const RESOURCE_DETAIL_RE =
  /^\/resources\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
const CONTRIBUTOR_DETAIL_RE =
  /^\/contributors\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
const DISCUSSION_DETAIL_RE =
  /^\/community\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;

export function buildShreePageContext(rawPathname: string | null | undefined): ShreePageContext {
  const pathname = (rawPathname || '/').split('?')[0] || '/';

  const resMatch = pathname.match(RESOURCE_DETAIL_RE);
  if (resMatch?.[1]) {
    return { pathname, section: 'resource_detail', entityId: resMatch[1] };
  }

  const contribMatch = pathname.match(CONTRIBUTOR_DETAIL_RE);
  if (contribMatch?.[1]) {
    return { pathname, section: 'contributor_detail', entityId: contribMatch[1] };
  }

  const discMatch = pathname.match(DISCUSSION_DETAIL_RE);
  if (discMatch?.[1]) {
    return { pathname, section: 'discussion_detail', entityId: discMatch[1] };
  }

  if (pathname === '/') return { pathname, section: 'home', entityId: null };
  if (pathname === '/resources' || pathname === '/study-hub') return { pathname, section: 'resources', entityId: null };
  if (pathname.startsWith('/teams')) return { pathname, section: 'teams', entityId: null };
  if (pathname === '/community') return { pathname, section: 'community', entityId: null };
  if (pathname.startsWith('/colleges')) return { pathname, section: 'colleges', entityId: null };
  if (pathname.startsWith('/events')) return { pathname, section: 'events', entityId: null };
  if (pathname.startsWith('/opportunities')) return { pathname, section: 'opportunities', entityId: null };
  if (pathname.startsWith('/notifications')) return { pathname, section: 'notifications', entityId: null };
  if (pathname === '/dashboard/verification') return { pathname, section: 'verification', entityId: null };
  if (pathname === '/contributors') return { pathname, section: 'contributors', entityId: null };
  if (pathname === '/dashboard') return { pathname, section: 'dashboard', entityId: null };
  if (pathname === '/dashboard/upload') return { pathname, section: 'upload', entityId: null };
  if (pathname === '/dashboard/uploads') return { pathname, section: 'uploads', entityId: null };
  if (pathname === '/dashboard/bookmarks') return { pathname, section: 'bookmarks', entityId: null };
  if (pathname === '/dashboard/peers') return { pathname, section: 'peers', entityId: null };
  if (pathname === '/dashboard/settings') return { pathname, section: 'settings', entityId: null };
  if (pathname === '/profile' || pathname === '/dashboard/profile') {
    return { pathname, section: 'profile', entityId: null };
  }
  if (pathname === '/onboarding') return { pathname, section: 'onboarding', entityId: null };
  if (
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password'
  ) {
    return { pathname, section: 'auth', entityId: null };
  }
  if (pathname === '/ai-assistant') return { pathname, section: 'ai_studio', entityId: null };
  if (pathname === '/founder') return { pathname, section: 'founder', entityId: null };
  if (pathname === '/about') return { pathname, section: 'about', entityId: null };
  if (pathname === '/contact') return { pathname, section: 'contact', entityId: null };
  if (pathname.startsWith('/moderator')) return { pathname, section: 'moderator', entityId: null };
  if (pathname.startsWith('/admin')) return { pathname, section: 'admin', entityId: null };

  return { pathname: pathname.slice(0, 120), section: 'other', entityId: null };
}

const SECTION_PROMPTS: Partial<Record<ShreePageSection, string[]>> = {
  resources: [
    'Find my semester notes',
    'Find previous year papers',
    'Filter notes by branch & semester',
    'How do helpful votes & bookmarks work?',
  ],
  teams: [
    'How do I create a project team?',
    'How do I join a team with an invite code?',
    'Can students from different colleges join one team?',
    'Explain team roles (Owner, Co-leader, Member, Viewer)',
  ],
  colleges: [
    'My college is not listed — how do I add it?',
    'How do college feeds work?',
    'Who can become an official college representative?',
    'Browse IITs, NITs, and engineering colleges',
  ],
  events: [
    'How do I submit a hackathon or fest?',
    'Are submitted events moderated?',
    'Find workshops or coding competitions',
    'How do I form a hackathon team?',
  ],
  opportunities: [
    'How do I share an internship listing?',
    'How are student opportunities verified?',
    'Prepare for engineering internship interviews',
    'Build a standout project portfolio on BTech Corner',
  ],
  verification: [
    'Is student verification mandatory?',
    'Are uploaded ID documents private?',
    'Institutional email vs document verification',
    'Can unverified students post and join teams?',
  ],
  resource_detail: [
    'Who uploaded this resource?',
    'Bookmark this resource',
    'Why can I download PPT instead of preview?',
    'How do I report wrong subject info?',
  ],
  community: [
    'How do I ask a question in Community?',
    'What is the Cross-Branch toggle?',
    'Find recent branch discussions',
    'How do Accepted Solutions work?',
  ],
  discussion_detail: [
    'How do I mark a reply as Solution?',
    'Who can pin or edit a thread?',
    'Find related semester notes',
    'Reply in Hindi / Hinglish help',
  ],
  contributors: [
    'How do contributor badges work?',
    'Show top BTech Corner contributors',
    'How is my branch privacy protected?',
    'How do I upload my first notes?',
  ],
  contributor_detail: [
    'How do contributor badges work?',
    'Why is semester hidden on some profiles?',
    'Find my semester notes',
    'How do I earn Top Contributor?',
  ],
  upload: [
    'Allowed file formats & 25 MB limit',
    'Why is College and Branch locked?',
    'What happens after submitting notes?',
    'Avoid SHA-256 duplicate error',
  ],
  uploads: [
    'Why is my upload not visible yet?',
    'Explain pending review vs rejected',
    'How do I edit or delete an upload?',
    'Why are approved uploads locked?',
  ],
  dashboard: [
    'Check my upload approval status',
    'Find my semester notes',
    'What can I do on my Dashboard?',
    'Explain a difficult topic',
  ],
  profile: [
    'How do I upload or change my avatar?',
    'Control college & branch visibility',
    'Check my upload approval status',
    'Change Dark mode & accent theme',
  ],
  settings: [
    'How do I switch Light / Dark / System theme?',
    'Are email and enrollment number private?',
    'How do I upload my profile photo?',
    'Change college or branch rules',
  ],
  auth: [
    'Why is Google/GitHub opening Onboarding?',
    'Resend verification email steps',
    'Forgot or reset my password',
    'Enrollment number or email error help',
  ],
  onboarding: [
    'What details are needed for Onboarding?',
    'Are phone and enrollment private?',
    'Switch to another social account',
    'Explain public visibility toggles',
  ],
};

export function getContextualSuggestedPrompts(
  pageContext: ShreePageContext | null | undefined,
  adminDefaultPrompts: string[],
): string[] {
  if (!pageContext) return adminDefaultPrompts;
  const tailored = SECTION_PROMPTS[pageContext.section];
  if (tailored && tailored.length > 0) {
    return tailored;
  }
  return adminDefaultPrompts;
}
