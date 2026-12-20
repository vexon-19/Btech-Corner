import { requireAdminPageContext } from '@/lib/admin-auth';
import { AdminVerificationsClient } from '@/features/admin/AdminVerificationsClient';

export const dynamic = 'force-dynamic';

export default async function AdminVerificationsPage() {
  await requireAdminPageContext();
  return <AdminVerificationsClient />;
}
