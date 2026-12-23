import type { Metadata } from 'next';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { AdminBranchesView } from '@/features/admin/AdminBranchesView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Academic Branches Master Catalog',
  description:
    'Manage centralized academic branches and college-wise branch availability mappings.',
};

export default async function AdminBranchesPage() {
  await requireAdminPageContext();
  return <AdminBranchesView />;
}
