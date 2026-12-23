import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { getProjectDetailBundle, getTeamsHubBundle } from '@/lib/teams';
import { ProjectDetailView } from '@/features/teams/ProjectDetailView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Project Showcase',
  description: 'Explore student project architecture, live demos, code links, and peer feedback.',
};

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  const [bundle, hub] = await Promise.all([
    getProjectDetailBundle(id, ctx),
    ctx ? getTeamsHubBundle(ctx) : Promise.resolve(null),
  ]);

  if (bundle.schemaMissing) {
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

  if (!bundle.project) {
    notFound();
  }

  return (
    <ProjectDetailView
      initialProject={bundle.project}
      initialComments={bundle.comments}
      authContext={ctx}
      myTeams={hub?.myTeams ?? []}
    />
  );
}
