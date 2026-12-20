import type { Metadata } from 'next';
import { getAcademicCatalog } from '@/lib/academics';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminCommunityData } from '@/lib/admin-data';
import { AdminCommunityView } from '@/features/admin/AdminCommunityView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Community Management',
  description: 'Pin, hide, restore, and moderate campus discussions and replies.',
};

export default async function AdminCommunityPage() {
  await requireAdminPageContext();
  const [communityData, catalog] = await Promise.all([
    getAdminCommunityData(),
    getAcademicCatalog(),
  ]);

  return (
    <AdminCommunityView
      initialDiscussions={communityData.discussions}
      initialComments={communityData.comments}
      branches={catalog.branches}
    />
  );
}
