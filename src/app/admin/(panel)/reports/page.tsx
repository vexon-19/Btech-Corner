import type { Metadata } from 'next';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminReportsData } from '@/lib/admin-data';
import { AdminReportsView } from '@/features/admin/AdminReportsView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Reports Center',
  description: 'Review user-submitted abuse, copyright, spam, and misleading content reports.',
};

export default async function AdminReportsPage() {
  await requireAdminPageContext();
  const data = await getAdminReportsData();

  return (
    <AdminReportsView
      initialReports={data.reports}
      staffOptions={data.staffOptions}
    />
  );
}
