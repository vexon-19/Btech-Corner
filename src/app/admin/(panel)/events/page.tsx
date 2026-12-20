import { requireAdminPageContext } from '@/lib/admin-auth';
import { AdminEventsClient } from '@/features/admin/AdminEventsClient';

export const dynamic = 'force-dynamic';

export default async function AdminEventsPage() {
  await requireAdminPageContext();
  return <AdminEventsClient />;
}
