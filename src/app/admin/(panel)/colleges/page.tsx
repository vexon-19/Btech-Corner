import { requireAdminPageContext } from '@/lib/admin-auth';
import { AdminCollegesClient } from '@/features/admin/AdminCollegesClient';

export const dynamic = 'force-dynamic';

export default async function AdminCollegesPage() {
  await requireAdminPageContext();
  return <AdminCollegesClient />;
}
