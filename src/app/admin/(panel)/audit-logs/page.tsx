import type { Metadata } from 'next';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminAuditLogsData } from '@/lib/admin-data';
import { AdminAuditLogsView } from '@/features/admin/AdminAuditLogsView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Audit Logs',
  description: 'Append-only compliance trail of administrative actions across BTech Corner.',
};

export default async function AdminAuditLogsPage() {
  await requireAdminPageContext();
  const logs = await getAdminAuditLogsData(200);

  return <AdminAuditLogsView initialLogs={logs} />;
}
