export interface BranchLike {
  id: string;
  name: string;
  shortName?: string | null;
  code?: string | null;
  collegeId?: string | null;
}

export interface DeduplicatedBranchOption {
  /** Stable canonical key derived from normalized DB shortName/code/name. */
  key: string;
  /** Stable representative branch UUID (prefers preferredCollegeId when present). */
  id: string;
  /** Every unique active DB branch UUID represented by this option across colleges. */
  branchIds: string[];
  /** Cleanest DB display name (prefers the fuller canonical name, e.g. "Computer Science & Engineering"). */
  name: string;
  shortName: string;
  code: string;
}

function normalizeBranchKey(branch: BranchLike): string {
  const shortNorm = (branch.shortName ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (shortNorm) return shortNorm;
  const codeNorm = (branch.code ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (codeNorm) return codeNorm;
  return branch.name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Deduplicates college-specific branch rows into unique, alphabetically sorted
 * dropdown options WITHOUT modifying database records or inventing hardcoded lists.
 *
 * - When `collegeId` is supplied, restricts strictly to that college's branches.
 * - Across multiple colleges, groups matching branches by normalized `shortName`
 *   (falling back to `code` then `name`), retains every matching DB UUID in `branchIds`,
 *   picks the fullest existing DB `name` (e.g. "Computer Science & Engineering" over "CSE"),
 *   and keeps a deterministic primary `id` (preferring `preferredCollegeId` when present).
 */
export function deduplicateBranches<T extends BranchLike>(
  branches: T[],
  options: {
    collegeId?: string;
    preferredCollegeId?: string;
  } = {},
): DeduplicatedBranchOption[] {
  const scoped = options.collegeId
    ? branches.filter((b) => b.collegeId === options.collegeId)
    : branches;

  const groups = new Map<
    string,
    {
      key: string;
      primaryId: string;
      hasPreferredId: boolean;
      branchIds: Set<string>;
      bestName: string;
      shortName: string;
      code: string;
    }
  >();

  for (const branch of scoped) {
    if (!branch?.id || !branch.name?.trim()) continue;

    const key = normalizeBranchKey(branch);
    const trimmedName = branch.name.trim();
    const trimmedShort = (branch.shortName ?? '').trim() || trimmedName;
    const trimmedCode = (branch.code ?? '').trim() || trimmedShort;
    const isPreferred = Boolean(
      options.preferredCollegeId && branch.collegeId === options.preferredCollegeId,
    );

    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        key,
        primaryId: branch.id,
        hasPreferredId: isPreferred,
        branchIds: new Set([branch.id]),
        bestName: trimmedName,
        shortName: trimmedShort,
        code: trimmedCode,
      });
      continue;
    }

    existing.branchIds.add(branch.id);

    if (isPreferred && !existing.hasPreferredId) {
      existing.primaryId = branch.id;
      existing.hasPreferredId = true;
    } else if (!existing.hasPreferredId && branch.id < existing.primaryId) {
      // Deterministic representative UUID when no preferred college is specified
      existing.primaryId = branch.id;
    }

    // Prefer fuller descriptive name from DB (e.g., "Computer Science & Engineering" over "CSE")
    if (
      trimmedName.length > existing.bestName.length ||
      (trimmedName.length === existing.bestName.length &&
        trimmedName.localeCompare(existing.bestName, undefined, { sensitivity: 'base' }) < 0)
    ) {
      existing.bestName = trimmedName;
    }
  }

  return Array.from(groups.values())
    .map((g) => ({
      key: g.key,
      id: g.primaryId,
      branchIds: Array.from(g.branchIds),
      name: g.bestName,
      shortName: g.shortName,
      code: g.code,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}
