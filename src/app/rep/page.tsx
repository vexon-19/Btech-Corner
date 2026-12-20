import type { Metadata } from 'next';
import { requireCollegeRepPageContext } from '@/lib/college-reps';
import { RepDashboardClient } from '@/features/rep/RepDashboardClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'College Representative Dashboard',
  description:
    'Scoped college administration workspace for Verified College Representatives on BTech Corner.',
  robots: { index: false, follow: false },
};

export default async function RepDashboardPage() {
  const repCtx = await requireCollegeRepPageContext();

  return (
    <RepDashboardClient
      repName={repCtx.auth.profile.fullName}
      isSuperAdmin={repCtx.isSuperAdmin}
      initialScope={{
        collegeId: repCtx.effectiveCollegeId,
        collegeName: repCtx.assignment?.collegeName ?? repCtx.auth.college.name,
        collegeShortName: repCtx.assignment?.collegeShortName ?? repCtx.auth.college.shortName,
        branchId: repCtx.effectiveBranchId,
        branchName: repCtx.assignment?.branchName ?? null,
        title: repCtx.assignment?.title ?? (repCtx.isSuperAdmin ? 'Super Admin Preview' : 'College Representative'),
        permissions: repCtx.permissions,
      }}
    />
  );
}
