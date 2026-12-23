import type { Metadata } from 'next';
import { getEmailConfigurationState } from '@/lib/email';
import { requireAdminPageContext } from '@/lib/admin-auth';
import { getAdminSettingsBundle } from '@/lib/admin-data';
import { AdminSettingsView } from '@/features/admin/AdminSettingsView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Settings & Roles',
  description:
    'Administrator password rotation, RBAC permissions, email alerts, theme controls, and academic catalog.',
};

export default async function AdminSettingsPage() {
  const [ctx, bundle] = await Promise.all([
    requireAdminPageContext(),
    getAdminSettingsBundle(),
  ]);

  const currentStaff = bundle.staff.find((s) => s.id === ctx.userId);
  const emailAlertState = getEmailConfigurationState();

  return (
    <AdminSettingsView
      currentAdmin={{
        userId: ctx.userId,
        fullName: ctx.profile.fullName,
        email: ctx.email,
        role: ctx.profile.role,
        adminUsername: currentStaff?.adminUsername ?? null,
        collegeName: ctx.college.shortName,
      }}
      initialSettings={bundle.settings}
      emailAlertState={emailAlertState}
      initialStaff={bundle.staff}
      colleges={bundle.colleges}
      initialMasterBranches={bundle.masterBranches}
      initialBranches={bundle.branches}
      semesters={bundle.semesters}
      initialSubjects={bundle.subjects}
    />
  );
}
