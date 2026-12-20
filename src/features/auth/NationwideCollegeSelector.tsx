'use client';

import React, { useMemo, useState } from 'react';
import { Building2, CheckCircle2, ChevronDown, Globe, GraduationCap, Search, X } from 'lucide-react';
import { INDIA_STATES_AND_UTS } from '@/data/india-directory';
import type { UniversityOption } from '@/lib/universities';
import type { StateOption } from '@/types/auth';
import { cn } from '@/lib/utils';

export const COLLEGE_NAME_DISCLAIMER =
  "Please enter your college's correct and complete official name. Make sure the spelling is accurate because this information will be used to personalize your college network and resources.";

interface NationwideCollegeSelectorProps {
  universities: UniversityOption[];
  states?: StateOption[];
  stateName: string;
  cityName: string;
  selectedUniversityId: string;
  collegeName: string;
  onChangeState: (state: string) => void;
  onChangeCity: (city: string) => void;
  onSelectUniversity: (universityId: string, university: UniversityOption | null) => void;
  onChangeCollegeName: (value: string) => void;
  universityError?: string;
  collegeNameError?: string;
  stateError?: string;
  cityError?: string;
}

/**
 * Replaces the legacy student college dropdown with:
 *   1. Searchable Indian University selector (across all 28 states & 8 UTs)
 *   2. Manual "Enter Your College Name" text input + official accuracy disclaimer
 */
export function NationwideCollegeSelector({
  universities,
  states,
  stateName,
  cityName,
  selectedUniversityId,
  collegeName,
  onChangeState,
  onChangeCity,
  onSelectUniversity,
  onChangeCollegeName,
  universityError,
  collegeNameError,
  stateError,
  cityError,
}: NationwideCollegeSelectorProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [univQuery, setUnivQuery] = useState('');
  const [filterByState, setFilterByState] = useState(false);

  const statesList = useMemo(
    () =>
      states && states.length > 0
        ? states
        : INDIA_STATES_AND_UTS.map((s) => ({ code: s.code, name: s.name, isUt: s.isUt })),
    [states],
  );

  const selectedUniversity = useMemo(
    () => universities.find((u) => u.id === selectedUniversityId) ?? null,
    [selectedUniversityId, universities],
  );

  const filteredUniversities = useMemo(() => {
    const q = univQuery.trim().toLowerCase();
    return universities.filter((u) => {
      if (filterByState && stateName && u.stateName.toLowerCase() !== stateName.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.shortName.toLowerCase().includes(q) ||
        u.stateName.toLowerCase().includes(q) ||
        u.cityName.toLowerCase().includes(q) ||
        u.category.toLowerCase().includes(q)
      );
    });
  }, [filterByState, stateName, univQuery, universities]);

  const inputClass = 'liquid-input mt-1.5 h-11 w-full px-3.5 text-sm';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-medium text-[var(--text-primary)]">Country</label>
          <div className="liquid-input mt-1.5 flex h-11 items-center gap-2 px-3.5 text-sm text-[var(--text-secondary)]">
            <Globe className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <span>India</span>
          </div>
        </div>

        <div>
          <label
            htmlFor="reg-state"
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            State / Union Territory
          </label>
          <select
            id="reg-state"
            value={stateName}
            onChange={(e) => onChangeState(e.target.value)}
            className={inputClass}
          >
            <option value="">Select state / UT...</option>
            {statesList.map((st) => (
              <option key={st.code} value={st.name}>
                {st.name}
                {st.isUt ? ' (UT)' : ''}
              </option>
            ))}
          </select>
          {stateError && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{stateError}</p>}
        </div>

        <div>
          <label
            htmlFor="reg-city"
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            City / District
          </label>
          <input
            id="reg-city"
            type="text"
            value={cityName}
            onChange={(e) => onChangeCity(e.target.value)}
            placeholder="e.g. Indore"
            className={inputClass}
          />
          {cityError && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{cityError}</p>}
        </div>
      </div>

      {/* Field 1: Searchable University Selector */}
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="university-trigger"
            className="block text-xs font-semibold text-[var(--text-primary)]"
          >
            Select University
          </label>
          <span className="font-mono text-[10px] text-[var(--text-muted)]">
            {universities.length} recognized Indian universities
          </span>
        </div>

        <button
          id="university-trigger"
          type="button"
          aria-expanded={dropdownOpen}
          aria-haspopup="listbox"
          onClick={() => setDropdownOpen((prev) => !prev)}
          className="liquid-input mt-1.5 flex h-11 w-full items-center justify-between gap-2 px-3.5 text-left text-sm"
        >
          <span className="flex min-w-0 items-center gap-2">
            <GraduationCap className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            {selectedUniversity ? (
              <span className="truncate text-[var(--text-primary)]">
                {selectedUniversity.name}
                {selectedUniversity.shortName ? ` (${selectedUniversity.shortName})` : ''}
              </span>
            ) : (
              <span className="truncate text-[var(--text-muted)]">
                Search &amp; select university (RGPV, DAVV, VTU, AKTU, Anna, SPPU...)
              </span>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {selectedUniversity && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear university selection"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectUniversity('', null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    onSelectUniversity('', null);
                  }
                }}
                className="rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            )}
            <ChevronDown
              className={cn(
                'h-4 w-4 text-[var(--text-muted)] transition-transform',
                dropdownOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </span>
        </button>

        {dropdownOpen && (
          <div className="mt-2 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] p-3 shadow-xl backdrop-blur-xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  autoFocus
                  value={univQuery}
                  onChange={(e) => setUnivQuery(e.target.value)}
                  placeholder="Type university name, acronym, state, or type..."
                  className="liquid-input h-9 w-full pr-3 pl-9 text-xs"
                />
              </div>
              {stateName && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={filterByState}
                    onChange={(e) => setFilterByState(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--accent)]"
                  />
                  <span>{stateName} only</span>
                </label>
              )}
            </div>

            <div
              role="listbox"
              aria-label="Indian universities"
              className="mt-2.5 max-h-56 space-y-1 overflow-y-auto pr-1"
            >
              {filteredUniversities.length > 0 ? (
                filteredUniversities.map((u) => {
                  const active = u.id === selectedUniversityId;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        onSelectUniversity(u.id, u);
                        if (!stateName && u.stateName) onChangeState(u.stateName);
                        if (!cityName && u.cityName) onChangeCity(u.cityName);
                        setDropdownOpen(false);
                        setUnivQuery('');
                      }}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition',
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                          : 'border-transparent hover:border-[var(--glass-stroke)] hover:bg-[var(--glass-surface-subtle)]',
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {u.name}
                          {u.shortName ? (
                            <span className="ml-1.5 font-mono text-[10px] font-medium text-[var(--accent)]">
                              ({u.shortName})
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                          {u.category} · {u.cityName ? `${u.cityName}, ` : ''}
                          {u.stateName}
                        </p>
                      </div>
                      {active && (
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-[var(--accent)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })
              ) : (
                <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                  No university matched &ldquo;{univQuery}&rdquo;. You can leave this blank and
                  enter your full college name below.
                </p>
              )}
            </div>
          </div>
        )}

        {universityError && (
          <p className="mt-1 text-xs text-red-600 dark:text-red-400">{universityError}</p>
        )}
      </div>

      {/* Field 2: Manual College Name Entry + Exact Required Disclaimer */}
      <div>
        <label
          htmlFor="manual-college-name"
          className="block text-xs font-semibold text-[var(--text-primary)]"
        >
          Enter Your College Name
        </label>
        <div className="relative">
          <Building2
            className="pointer-events-none absolute top-[56%] left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            id="manual-college-name"
            type="text"
            autoComplete="organization"
            value={collegeName}
            onChange={(e) => onChangeCollegeName(e.target.value)}
            placeholder="e.g. Shri G. S. Institute of Technology and Science"
            className={cn(inputClass, 'pl-10')}
          />
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          {COLLEGE_NAME_DISCLAIMER}
        </p>
        {collegeNameError && (
          <p className="mt-1 text-xs text-red-600 dark:text-red-400">{collegeNameError}</p>
        )}
      </div>
    </div>
  );
}
