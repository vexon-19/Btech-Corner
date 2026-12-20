import type { ConfigurableSocialLink, NavItem } from '@/types';

export const SITE_CONFIG = {
  brandName: 'BTECH CORNER',
  shortName: 'BTech Corner',
  tagline: "INDIA'S ENGINEERING STUDENT COMMUNITY.",
  description:
    "India's Engineering Student Community — One platform, multiple colleges, endless opportunities. Study Hub, Teams, Community Feeds, Colleges, Events, Opportunities, and AI Assistance.",
  institution: {
    name: 'IPS Academy, Institute of Engineering & Science, Indore',
    shortName: 'IPS Academy, Indore',
    initialRolloutNote:
      'Initially rolling out for IPS Academy, Institute of Engineering & Science, Indore — with multi-college architecture built in.',
  },
  founder: {
    name: 'Shivanshu Soni',
    initials: 'SS',
    role: 'Founder of BTech Corner',
    course: 'B.Tech CSE (Cybersecurity)',
    institution: 'IPS Academy, Institute of Engineering & Science, Indore',
    expectedImagePath: '/images/founder-shivanshu.webp',
    introParagraphs: [
      "Hello, I'm Shivanshu Soni, the founder of BTech Corner and a B.Tech CSE Cybersecurity student at IPS Academy, Indore.",
      'I started BTech Corner with a simple idea: students should not have to search across countless platforms to find the resources they need for their academic journey.',
      'I believe students can learn faster and achieve more when they share knowledge, collaborate and support one another.',
      'BTech Corner is my initiative to bring that idea to life — a platform built around learning, sharing and growing together.',
    ],
  },
} as const;

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  { label: 'Home', href: '/', group: 'primary', description: 'Platform overview' },
  { label: 'Study Hub', href: '/resources', group: 'primary', description: 'Branch-wise notes & PYQs' },
  { label: 'Teams', href: '/teams', group: 'primary', description: 'Cross-college teams & projects' },
  { label: 'Community', href: '/community', group: 'primary', description: 'My College & India feeds' },
  { label: 'Events', href: '/events', group: 'primary', description: 'Hackathons, workshops & fests' },
  { label: 'Opportunities', href: '/opportunities', group: 'primary', description: 'Internships & programmes' },
  { label: 'AI Assistant', href: '/ai-assistant', group: 'primary', description: 'SHREE AI study companion' },
  { label: 'Profile', href: '/profile', group: 'primary', description: 'Your /@username profile' },
];

export const AUTH_NAV_ITEMS: NavItem[] = [
  { label: 'Login', href: '/login', group: 'auth' },
  { label: 'Get Started', href: '/register', group: 'cta' },
];

export function getFounderSocialLinks(): ConfigurableSocialLink[] {
  const instagram =
    process.env.NEXT_PUBLIC_FOUNDER_INSTAGRAM_URL?.trim() || 'https://insta.oia.bio/shivanshu';
  const linkedin =
    process.env.NEXT_PUBLIC_FOUNDER_LINKEDIN_URL?.trim() || 'https://linkedin.oia.bio/shivanshu';
  const github =
    process.env.NEXT_PUBLIC_FOUNDER_GITHUB_URL?.trim() || 'https://Github.openinapp.link/Shivanshu';
  const portfolio =
    process.env.NEXT_PUBLIC_FOUNDER_PORTFOLIO_URL?.trim() || 'https://openinapp.link/pf5cx';

  return [
    {
      id: 'instagram',
      label: 'Instagram',
      url: instagram,
      envVarName: 'NEXT_PUBLIC_FOUNDER_INSTAGRAM_URL',
    },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      url: linkedin,
      envVarName: 'NEXT_PUBLIC_FOUNDER_LINKEDIN_URL',
    },
    {
      id: 'github',
      label: 'GitHub',
      url: github,
      envVarName: 'NEXT_PUBLIC_FOUNDER_GITHUB_URL',
    },
    {
      id: 'portfolio',
      label: 'Portfolio',
      url: portfolio,
      envVarName: 'NEXT_PUBLIC_FOUNDER_PORTFOLIO_URL',
    },
  ];
}

export function getPlatformContactEmail(): string | null {
  return process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null;
}
