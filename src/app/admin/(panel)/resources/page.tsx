import type { Metadata } from 'next';
import { getAcademicCatalog } from '@/lib/academics';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminResourcesList } from '@/lib/admin-data';
import { AdminResourcesView } from '@/features/admin/AdminResourcesView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Resource Moderation',
  description: 'Review pending academic uploads, duplicate hashes, and reported files.',
};

export default async function AdminResourcesPage() {
  await requireAdminPageContext();
  const [resources, catalog] = await Promise.all([
    getAdminResourcesList(),
    getAcademicCatalog(),
  ]);

  return (
    <AdminResourcesView
      initialResources={resources}
      branches={catalog.branches}
    />
  );
}
