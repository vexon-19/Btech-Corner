import type { Metadata } from 'next';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminSecurityBundle } from '@/lib/admin-data';
import { AdminSecurityView } from '@/features/admin/AdminSecurityView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Security Center',
  description: 'Monitor suspicious logins, blocked download attempts, permission overrides, and alert status.',
};

export default async function AdminSecurityPage() {
  await requireAdminPageContext();
  const bundle = await getAdminSecurityBundle();

  return <AdminSecurityView initialBundle={bundle} />;
}
