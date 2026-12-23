'use client';

import React, { useMemo, useState } from 'react';
import { Briefcase, Calendar, ExternalLink, PlusCircle, Search, X } from 'lucide-react';
import type { OpportunityItem } from '@/lib/events-opportunities';
import { cn } from '@/lib/utils';

const OPP_TYPES = [
  { id: 'all', label: 'All' },
  { id: 'internship', label: 'Internships' },
  { id: 'student_programme', label: 'Student Programmes' },
  { id: 'competition', label: 'Competitions' },
  { id: 'workshop', label: 'Workshops' },
  { id: 'career', label: 'Career' },
] as const;

export function OpportunitiesClient({
  initialItems,
  isAuthenticated,
  schemaMissing,
}: {
  initialItems: OpportunityItem[];
  isAuthenticated: boolean;
  schemaMissing: boolean;
}) {
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [opportunityType, setOpportunityType] = useState('internship');
  const [organizationName, setOrganizationName] = useState('');
  const [workMode, setWorkMode] = useState<'remote' | 'onsite' | 'hybrid'>('remote');
  const [stipendOrReward, setStipendOrReward] = useState('');
  const [deadline, setDeadline] = useState('');
  const [applyUrl, setApplyUrl] = useState('');
  const [eligibility, setEligibility] = useState('B.Tech / B.E. / Diploma / M.Tech');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialItems.filter((item) => {
      if (typeFilter !== 'all' && item.opportunityType !== typeFilter) return false;
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.organizationName.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [initialItems, search, typeFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/opportunities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          opportunityType,
          organizationName,
          workMode,
          stipendOrReward,
          deadline,
          applyUrl,
          eligibility,
          description,
        }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || 'Could not submit opportunity.' });
        return;
      }
      setFeedback({ ok: true, text: json.message || 'Opportunity submitted for moderation!' });
      setTitle('');
      setOrganizationName('');
      setDescription('');
      setApplyUrl('');
    } catch {
      setFeedback({ ok: false, text: 'Network error submitting opportunity.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {schemaMissing && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-300">
          Apply SQL migration <code>0014_all_india_network.sql</code> in Supabase SQL Editor to
          enable Opportunities moderation and live listings.
        </div>
      )}

      <div className="liquid-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-0 flex-1 sm:min-w-[240px]">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search internships, fellowships, competitions..."
              className="liquid-input h-11 w-full pr-4 pl-10 text-sm"
            />
          </div>
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold text-[var(--accent-foreground)]"
            >
              <PlusCircle className="h-4 w-4" />
              Share Opportunity
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {OPP_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition',
                typeFilter === t.id
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)]',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="liquid-card p-10 text-center">
          <Briefcase className="mx-auto h-8 w-8 text-[var(--accent)]" />
          <h2 className="mt-3 font-serif text-xl font-medium text-[var(--text-primary)]">
            No verified opportunities published yet
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Listings undergo admin review before publication to keep opportunities accurate and safe
            for students.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <article key={item.id} className="liquid-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase">
                  <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent)]">
                    {item.opportunityType.replace('_', ' ')}
                  </span>
                  <span className="text-[var(--text-muted)]">{item.workMode}</span>
                </div>
                <h3 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
                  {item.organizationName}
                  {item.stipendOrReward ? ` · ${item.stipendOrReward}` : ''}
                </p>
                <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {item.description}
                </p>
                <p className="mt-3 text-[11px] text-[var(--text-muted)]">
                  Eligibility: {item.eligibility}
                </p>
                {item.deadline && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <Calendar className="h-3 w-3 text-[var(--accent)]" />
                    Deadline: {item.deadline}
                  </p>
                )}
              </div>
              {item.applyUrl && (
                <a
                  href={item.applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)]"
                >
                  Apply Now <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="liquid-panel-strong max-h-[90vh] w-full max-w-xl space-y-3 overflow-y-auto rounded-3xl p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-medium">Submit Opportunity for Review</h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            {feedback && (
              <div
                className={
                  feedback.ok
                    ? 'rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-2.5 text-xs text-emerald-700 dark:text-emerald-300'
                    : 'rounded-xl border border-red-500/35 bg-red-500/10 p-2.5 text-xs text-red-700 dark:text-red-300'
                }
              >
                {feedback.text}
              </div>
            )}
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Role / Program Title"
              className="liquid-input h-10 w-full px-3 text-xs"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                value={opportunityType}
                onChange={(e) => setOpportunityType(e.target.value)}
                className="liquid-input h-10 px-3 text-xs"
              >
                {OPP_TYPES.filter((t) => t.id !== 'all').map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <select
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value as 'remote' | 'onsite' | 'hybrid')}
                className="liquid-input h-10 px-3 text-xs"
              >
                <option value="remote">Remote</option>
                <option value="onsite">On-site</option>
                <option value="hybrid">Hybrid</option>
              </select>
              <input
                type="text"
                required
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="Company / Organization"
                className="liquid-input h-10 px-3 text-xs"
              />
              <input
                type="text"
                value={stipendOrReward}
                onChange={(e) => setStipendOrReward(e.target.value)}
                placeholder="Stipend / Reward (optional)"
                className="liquid-input h-10 px-3 text-xs"
              />
              <input
                type="text"
                value={eligibility}
                onChange={(e) => setEligibility(e.target.value)}
                placeholder="Eligibility"
                className="liquid-input h-10 px-3 text-xs"
              />
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="liquid-input h-10 px-3 text-xs"
              />
            </div>
            <input
              type="url"
              value={applyUrl}
              onChange={(e) => setApplyUrl(e.target.value)}
              placeholder="Official Application URL (https://...)"
              className="liquid-input h-10 w-full px-3 text-xs"
            />
            <textarea
              rows={3}
              required
              minLength={20}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Role summary, required skills, timeline..."
              className="liquid-input w-full px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full border border-[var(--glass-stroke)] px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-foreground)] disabled:opacity-50"
              >
                {busy ? 'Submitting...' : 'Submit for Moderation'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
