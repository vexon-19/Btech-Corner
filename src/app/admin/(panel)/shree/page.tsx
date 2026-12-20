import type { Metadata } from 'next';
import { isSuperAdminRole, requireAdminPageContext } from '@/lib/admin-auth';
import { getShreeAdminAnalytics } from '@/lib/shree-ai';
import { AdminShreeView } from '@/features/admin/AdminShreeView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'SHREE AI Settings & Analytics',
  description: 'Configure SHREE AI visibility, prompts, welcome greeting, and privacy-safe usage metrics.',
};

export default async function AdminShreePage() {
  const ctx = await requireAdminPageContext();
  const data = await getShreeAdminAnalytics();

  return (
    <AdminShreeView
      initialData={data}
      isSuperAdmin={isSuperAdminRole(ctx.profile.role)}
    />
  );
}
