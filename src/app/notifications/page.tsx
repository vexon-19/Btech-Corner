import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Bell } from 'lucide-react';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { NotificationsPageClient } from '@/features/notifications/NotificationsPageClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Notifications & Preferences',
  description: 'Manage your BTech Corner alerts, team invites, follows, and event updates.',
};

export default async function NotificationsPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/notifications&reason=auth_required');

  const res = await supabaseRestRequest<
    {
      id: string;
      title: string;
      body: string;
      link_href: string | null;
      is_read: boolean;
      created_at: string;
    }[]
  >(
    `/notifications?user_id=eq.${encodeURIComponent(ctx.userId)}&dismissed_at=is.null&order=created_at.desc&limit=50&select=id,title,body,link_href,is_read,created_at`,
    { accessToken: ctx.accessToken, expectedErrorCodes: ['42P01', 'PGRST205', '42703'] },
  );

  const items = (res.data ?? []).map((n) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    linkHref: n.link_href,
    isRead: Boolean(n.is_read),
    createdAt: n.created_at,
  }));

  return (
    <section className="relative min-h-[82vh] overflow-hidden border-b border-[var(--glass-stroke)] py-12">
      <div className="mx-auto max-w-[1160px] space-y-6 px-5 sm:px-8">
        <div className="border-b border-[var(--glass-stroke)] pb-5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--accent)]">
            <Bell className="h-3.5 w-3.5" /> Activity Center
          </span>
          <h1 className="mt-3 font-serif text-4xl font-medium text-[var(--text-primary)]">
            Notifications
          </h1>
        </div>

        <NotificationsPageClient
          initialItems={items}
          initialPrefs={
            ctx.preferences.notifications ?? {
              follows: true,
              engagement: true,
              teams: true,
              college: true,
              events: true,
            }
          }
        />
      </div>
    </section>
  );
}
