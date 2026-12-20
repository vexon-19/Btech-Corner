import type { Metadata } from 'next';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminBugReportsData } from '@/lib/admin-data';
import { AdminBugReportsView } from '@/features/admin/AdminBugReportsView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bug Reports',
  description: 'Triage platform bug reports, screenshots, severity levels, and resolution notes.',
};

export default async function AdminBugReportsPage() {
  await requireAdminPageContext();
  const data = await getAdminBugReportsData();

  return (
    <AdminBugReportsView
      initialReports={data.bugReports}
      staffOptions={data.staffOptions}
      migrationReady={data.migrationReady}
    />
  );
}
