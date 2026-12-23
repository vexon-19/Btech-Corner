import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Lock } from 'lucide-react';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { getTeamWorkspaceDetail } from '@/lib/teams';
import { TeamWorkspaceView } from '@/features/teams/TeamWorkspaceView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Team Workspace',
  description: 'Collaborate inside a BTech Corner team workspace.',
};

export default async function TeamWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, sp, ctx] = await Promise.all([
    params,
    searchParams,
    getAuthenticatedContext(),
  ]);

  const res = await getTeamWorkspaceDetail(id, ctx);

  if (res.schemaMissing) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16">
        <div className="liquid-panel p-8 text-center">
          <p className="font-mono text-xs uppercase text-amber-600 dark:text-amber-400">SQL Migration Pending</p>
          <h1 className="mt-2 font-serif text-2xl text-[var(--text-primary)]">
            Run supabase/migrations/0013_teams_and_projects_module.sql first
          </h1>
        </div>
      </div>
    );
  }

  if (res.notFound) {
    notFound();
  }

  if (res.accessDenied || !res.detail) {
    return (
      <div className="mx-auto max-w-xl px-5 py-16">
        <div className="liquid-panel p-8 text-center space-y-4">
          <Lock className="mx-auto h-10 w-10 text-[var(--accent)]" />
          <h1 className="font-serif text-2xl font-medium text-[var(--text-primary)]">
            Private Team Workspace
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Only active members with an invitation can open this private team workspace.
          </p>
          <div className="flex justify-center gap-3">
            {!ctx && (
              <LiquidLinkButton href={`/login?next=/teams/${encodeURIComponent(id)}`} variant="primary">
                Sign In
              </LiquidLinkButton>
            )}
            <Link
              href="/teams"
              className="inline-flex h-10 items-center rounded-full border border-[var(--glass-stroke)] px-5 text-xs font-semibold text-[var(--text-primary)]"
            >
              Back to Teams Hub
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const rawTab = sp.tab;
  const initialTab =
    rawTab === 'tasks' ||
    rawTab === 'members' ||
    rawTab === 'requests' ||
    rawTab === 'announcements' ||
    rawTab === 'discussion' ||
    rawTab === 'files' ||
    rawTab === 'activity' ||
    rawTab === 'settings'
      ? rawTab === 'requests'
        ? 'members'
        : rawTab
      : 'overview';

  return (
    <TeamWorkspaceView
      initialDetail={res.detail}
      authContext={ctx}
      initialTab={initialTab}
    />
  );
}
