import type { Metadata } from 'next';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminTeamsBundle } from '@/lib/teams';
import { AdminTeamsView } from '@/features/admin/AdminTeamsView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Teams & Projects',
  description: 'Manage student teams, feature standout projects, and review project reports.',
};

export default async function AdminTeamsPage() {
  await requireAdminPageContext();
  const bundle = await getAdminTeamsBundle();

  return <AdminTeamsView initialBundle={bundle} />;
}
