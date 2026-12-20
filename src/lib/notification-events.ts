import {
  BadgeCheck,
  Bell,
  BookOpen,
  Calendar,
  Heart,
  Megaphone,
  ShieldCheck,
  Users,
} from 'lucide-react';

export const NOTIFICATIONS_UPDATED_EVENT = 'btech-notifications-updated';

export function notifyNotificationsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}

export interface NotificationVisualItem {
  id: string;
  title: string;
  body: string;
  linkHref: string | null;
  isRead: boolean;
  createdAt: string;
}

export function getNotificationIcon(title: string, linkHref: string | null) {
  const haystack = `${title} ${linkHref ?? ''}`.toLowerCase();
  if (/representative|verified rep|\/rep/.test(haystack)) {
    return { Icon: BadgeCheck, tone: 'text-blue-600 dark:text-sky-400 bg-blue-500/12 border-blue-500/30' };
  }
  if (/team|invite|join request|\/teams/.test(haystack)) {
    return { Icon: Users, tone: 'text-indigo-600 dark:text-indigo-300 bg-indigo-500/12 border-indigo-500/30' };
  }
  if (/resource|approved|rejected|upload|\/resources/.test(haystack)) {
    return { Icon: BookOpen, tone: 'text-emerald-600 dark:text-emerald-300 bg-emerald-500/12 border-emerald-500/30' };
  }
  if (/event|hackathon|workshop|\/events/.test(haystack)) {
    return { Icon: Calendar, tone: 'text-amber-600 dark:text-amber-300 bg-amber-500/12 border-amber-500/30' };
  }
  if (/announcement|notice/.test(haystack)) {
    return { Icon: Megaphone, tone: 'text-violet-600 dark:text-violet-300 bg-violet-500/12 border-violet-500/30' };
  }
  if (/follow|like|comment|reply|\/community|\/@/.test(haystack)) {
    return { Icon: Heart, tone: 'text-rose-600 dark:text-rose-300 bg-rose-500/12 border-rose-500/30' };
  }
  if (/role|account|suspend|restored|verification|bug report|security/.test(haystack)) {
    return { Icon: ShieldCheck, tone: 'text-[var(--accent)] bg-[var(--accent-soft)] border-[var(--accent-border)]' };
  }
  return { Icon: Bell, tone: 'text-[var(--accent)] bg-[var(--accent-soft)] border-[var(--accent-border)]' };
}

export function formatNotificationRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  try {
    return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(new Date(ts));
  } catch {
    return iso.slice(0, 10);
  }
}
