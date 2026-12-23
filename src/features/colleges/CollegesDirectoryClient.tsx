'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  ExternalLink,
  MapPin,
  MessageSquare,
  PlusCircle,
  Rocket,
  Search,
  Users,
  X,
} from 'lucide-react';
import { COLLEGE_TYPES } from '@/data/india-directory';
import type { CollegeDirectoryCard } from '@/lib/colleges';

interface CollegesDirectoryClientProps {
  initialColleges: CollegeDirectoryCard[];
  states: { code: string; name: string; isUt: boolean }[];
  citiesByState: Record<string, string[]>;
  source: 'supabase' | 'default-seed';
}

export function CollegesDirectoryClient({
  initialColleges,
  states,
  citiesByState,
  source,
}: CollegesDirectoryClientProps) {
  const [stateFilter, setStateFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [showRequestModal, setShowRequestModal] = useState(false);

  // Submit missing college state
  const [reqName, setReqName] = useState('');
  const [reqShort, setReqShort] = useState('');
  const [reqState, setReqState] = useState(states[0]?.name || 'Madhya Pradesh');
  const [reqCity, setReqCity] = useState('');
  const [reqType, setReqType] = useState<(typeof COLLEGE_TYPES)[number]>('Engineering Institute');
  const [reqWebsite, setReqWebsite] = useState('');
  const [reqInfo, setReqInfo] = useState('');
  const [reqFeedback, setReqFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [reqBusy, setReqBusy] = useState(false);

  const cityOptions = useMemo(() => {
    if (stateFilter === 'all') return [];
    const fromMap = citiesByState[stateFilter] ?? [];
    const fromList = initialColleges
      .filter((c) => c.state === stateFilter)
      .map((c) => c.city);
    return Array.from(new Set([...fromMap, ...fromList])).sort((a, b) => a.localeCompare(b));
  }, [citiesByState, initialColleges, stateFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialColleges.filter((c) => {
      if (stateFilter !== 'all' && c.state !== stateFilter) return false;
      if (cityFilter !== 'all' && c.city !== cityFilter) return false;
      if (typeFilter !== 'all' && !c.collegeType.toLowerCase().includes(typeFilter.toLowerCase())) {
        return false;
      }
      if (q) {
        return (
          c.name.toLowerCase().includes(q) ||
          c.shortName.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q) ||
          c.state.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [cityFilter, initialColleges, search, stateFilter, typeFilter]);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqBusy(true);
    setReqFeedback(null);
    try {
      const res = await fetch('/api/colleges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collegeName: reqName,
          shortName: reqShort,
          country: 'India',
          state: reqState,
          city: reqCity,
          collegeType: reqType,
          websiteUrl: reqWebsite,
          supportingInfo: reqInfo,
        }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setReqFeedback({ ok: false, text: json.error || 'Could not submit request.' });
        return;
      }
      setReqFeedback({ ok: true, text: json.message || 'Submitted for admin approval!' });
      setReqName('');
      setReqShort('');
      setReqCity('');
      setReqWebsite('');
      setReqInfo('');
    } catch {
      setReqFeedback({ ok: false, text: 'Network error submitting college request.' });
    } finally {
      setReqBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="liquid-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-0 flex-1 sm:min-w-[240px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search IIT, NIT, IIIT, IPS Academy, city, or state..."
              className="liquid-input h-11 w-full pr-4 pl-10 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowRequestModal(true)}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold text-[var(--accent-foreground)] shadow-[0_6px_18px_-6px_var(--accent-glow)]"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>My College Is Not Listed</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            aria-label="Filter by state"
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setCityFilter('all');
            }}
            className="liquid-input h-10 px-3 text-xs"
          >
            <option value="all">All States &amp; UTs</option>
            {states.map((s) => (
              <option key={s.code} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by city"
            value={cityFilter}
            disabled={stateFilter === 'all'}
            onChange={(e) => setCityFilter(e.target.value)}
            className="liquid-input h-10 px-3 text-xs disabled:opacity-50"
          >
            <option value="all">All Cities</option>
            {cityOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by college type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="liquid-input h-10 px-3 text-xs"
          >
            <option value="all">All Institution Types</option>
            {COLLEGE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <span>
            Showing <strong className="text-[var(--text-primary)]">{filtered.length}</strong>{' '}
            verified campus{filtered.length === 1 ? '' : 'es'}
          </span>
          <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
            Catalog source: {source === 'supabase' ? 'Live Database' : 'Seed Fallback'}
          </span>
        </div>
      </div>

      {/* Directory Grid */}
      {filtered.length === 0 ? (
        <div className="liquid-card p-10 text-center">
          <Building2 className="mx-auto h-8 w-8 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-xl font-medium text-[var(--text-primary)]">
            No matching colleges found
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Try clearing filters or submit your college to our directory.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((college) => (
            <div key={college.id} className="liquid-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)]">
                    {college.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={college.logoUrl}
                        alt={college.shortName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Building2 className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                      {college.collegeType}
                    </span>
                    <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold text-[var(--text-primary)]">
                      {college.name}
                    </h3>
                  </div>
                </div>

                <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                  <span>
                    {college.city}, {college.state}
                  </span>
                </p>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-2.5 text-center text-[11px]">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">
                      <Users className="mx-auto mb-0.5 h-3.5 w-3.5 text-[var(--accent)]" />
                      {college.studentCount}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">Students</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">
                      <Rocket className="mx-auto mb-0.5 h-3.5 w-3.5 text-[var(--accent)]" />
                      {college.projectCount}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">Projects</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">
                      <MessageSquare className="mx-auto mb-0.5 h-3.5 w-3.5 text-[var(--accent)]" />
                      {college.postCount}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">Posts</p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                <Link
                  href={`/colleges/${encodeURIComponent(college.id)}`}
                  className="inline-flex h-9 flex-1 items-center justify-center rounded-full bg-[var(--accent-soft)] px-4 text-xs font-semibold text-[var(--accent)] transition hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)]"
                >
                  Open Campus Page
                </Link>
                {college.websiteUrl && (
                  <a
                    href={college.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Visit ${college.shortName} official website`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Request Missing College Modal */}
      {showRequestModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={(e) => void handleRequestSubmit(e)}
            className="liquid-panel-strong w-full max-w-lg space-y-4 rounded-3xl p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">
                Submit Your College
              </h2>
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                aria-label="Close modal"
                className="rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Administrators review every submission to prevent duplicate college records.
            </p>
            {reqFeedback && (
              <div
                className={
                  reqFeedback.ok
                    ? 'rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300'
                    : 'rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300'
                }
              >
                {reqFeedback.text}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={reqName}
                onChange={(e) => setReqName(e.target.value)}
                placeholder="Official College Name"
                className="liquid-input h-10 px-3 text-xs sm:col-span-2"
              />
              <input
                type="text"
                value={reqShort}
                onChange={(e) => setReqShort(e.target.value)}
                placeholder="Short Name"
                className="liquid-input h-10 px-3 text-xs"
              />
              <select
                value={reqType}
                onChange={(e) => setReqType(e.target.value as (typeof COLLEGE_TYPES)[number])}
                className="liquid-input h-10 px-3 text-xs"
              >
                {COLLEGE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={reqState}
                onChange={(e) => setReqState(e.target.value)}
                className="liquid-input h-10 px-3 text-xs"
              >
                {states.map((s) => (
                  <option key={s.code} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={reqCity}
                onChange={(e) => setReqCity(e.target.value)}
                placeholder="City"
                className="liquid-input h-10 px-3 text-xs"
              />
              <input
                type="url"
                value={reqWebsite}
                onChange={(e) => setReqWebsite(e.target.value)}
                placeholder="Official Website URL (optional)"
                className="liquid-input h-10 px-3 text-xs sm:col-span-2"
              />
              <textarea
                rows={2}
                value={reqInfo}
                onChange={(e) => setReqInfo(e.target.value)}
                placeholder="Affiliation / AISHE / supporting info (optional)"
                className="liquid-input px-3 py-2 text-xs sm:col-span-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                className="rounded-full border border-[var(--glass-stroke)] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reqBusy}
                className="rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-foreground)] disabled:opacity-50"
              >
                {reqBusy ? 'Submitting...' : 'Submit for Review'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
