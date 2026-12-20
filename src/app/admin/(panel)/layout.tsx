import type { Metadata } from 'next';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { AdminShell } from '@/components/admin/AdminShell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'Admin Control Center',
    template: '%s · Admin · BTech Corner',
  },
  description: 'Server-protected administrative control workspace for BTech Corner.',
};

export default async function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requireAdminPageContext();
  return <AdminShell context={ctx}>{children}</AdminShell>;
}
