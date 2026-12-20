import type { Metadata } from 'next';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { isSuperAdminRole, requireAdminPageContext } from '@/lib/admin-auth';
import { AdminRepresentativesClient } from '@/features/admin/AdminRepresentativesClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'College Representatives',
  description:
    'Appoint, configure permissions, audit, and revoke official Verified College Representatives.',
};

export default async function AdminRepresentativesPage() {
  const ctx = await requireAdminPageContext();

  if (!isSuperAdminRole(ctx.profile.role)) {
    return (
      <div className="liquid-card p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
          Super Admin Privileges Required
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
          Only Super Admin may appoint, modify, or revoke Verified College Representatives.
        </p>
        <Link
          href="/admin"
          className="mt-6 inline-flex h-10 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
        >
          Return to Admin Overview
        </Link>
      </div>
    );
  }

  return <AdminRepresentativesClient />;
}
