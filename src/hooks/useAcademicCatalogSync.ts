'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AcademicCatalog } from '@/types/auth';

interface UseAcademicCatalogSyncOptions {
  initialCatalog: AcademicCatalog;
  selectedCollegeId: string;
  selectedBranchId: string;
  onSyncCollegeId: (collegeId: string) => void;
  onSyncBranchId: (branchId: string) => void;
}

/**
 * Keeps registration / onboarding college & branch dropdowns synchronized with
 * live database UUIDs and automatically refreshes if SSR served default-seed options.
 */
export function useAcademicCatalogSync({
  initialCatalog,
  selectedCollegeId,
  selectedBranchId,
  onSyncCollegeId,
  onSyncBranchId,
}: UseAcademicCatalogSyncOptions) {
  const [catalog, setCatalog] = useState<AcademicCatalog>(initialCatalog);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refreshCatalog = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch('/api/academics/options', { cache: 'no-store' });
      if (!res.ok) return;
      const next = (await res.json()) as AcademicCatalog;
      if (Array.isArray(next.colleges) && next.colleges.length > 0) {
        setCatalog(next);
      }
    } catch {
      // Retain existing catalog when network request fails
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (initialCatalog.source !== 'default-seed') return;

    let active = true;
    void (async () => {
      try {
        const res = await fetch('/api/academics/options', { cache: 'no-store' });
        if (!res.ok || !active) return;
        const next = (await res.json()) as AcademicCatalog;
        if (active && next.source === 'supabase' && next.colleges.length > 0) {
          setCatalog(next);
        }
      } catch {
        // Ignore transient background refresh failures
      }
    })();

    return () => {
      active = false;
    };
  }, [initialCatalog.source]);

  const filteredBranches = useMemo(
    () => catalog.branches.filter((b) => b.collegeId === selectedCollegeId),
    [catalog.branches, selectedCollegeId],
  );

  useEffect(() => {
    if (catalog.colleges.length === 0) return;

    const matchedCollege = catalog.colleges.some((c) => c.id === selectedCollegeId);
    if (!matchedCollege) {
      const nextCollegeId = catalog.colleges[0].id;
      onSyncCollegeId(nextCollegeId);
      const nextBranches = catalog.branches.filter((b) => b.collegeId === nextCollegeId);
      onSyncBranchId(nextBranches[0]?.id ?? '');
      return;
    }

    if (
      filteredBranches.length > 0 &&
      !filteredBranches.some((b) => b.id === selectedBranchId)
    ) {
      onSyncBranchId(filteredBranches[0].id);
    }
  }, [
    catalog.branches,
    catalog.colleges,
    filteredBranches,
    onSyncBranchId,
    onSyncCollegeId,
    selectedBranchId,
    selectedCollegeId,
  ]);

  return {
    catalog,
    filteredBranches,
    isRefreshing,
    isUsingFallbackCatalog: catalog.source === 'default-seed',
    refreshCatalog,
  };
}
