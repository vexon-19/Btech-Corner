import { requireAdminPageContext } from '@/lib/admin-auth';
import { isSuperAdminRole } from '@/lib/roles';
import { AdminEventsClient } from '@/features/admin/AdminEventsClient';

export const dynamic = 'force-dynamic';

export default async function AdminEventsPage() {
  const ctx = await requireAdminPageContext();
  return <AdminEventsClient isSuperAdmin={isSuperAdminRole(ctx.profile.role)} />;
}
