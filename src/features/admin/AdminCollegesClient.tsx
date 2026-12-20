'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  Merge,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { COLLEGE_TYPES, INDIA_STATES_AND_UTS } from '@/data/india-directory';

interface CollegeRow {
  id: string;
  code: string;
  name: string;
  short_name: string;
  city: string;
  state: string;
  college_type?: string;
  website_url?: string | null;
  logo_url?: string | null;
  approval_status?: string;
  is_active: boolean;
}

interface CollegeRequestRow {
  id: string;
  college_name: string;
  short_name: string;
  city: string;
  state: string;
  college_type: string;
  website_url: string | null;
  supporting_info: string;
  status: string;
  created_at: string;
}

interface CollegeRepRow {
  id: string;
  college_id: string;
  branch_id: string | null;
  user_id: string;
  title: string;
  is_active: boolean;
  created_at: string;
  colleges?: { short_name: string } | null;
  branches?: { name: string } | null;
  profiles?: { full_name: string; username?: string | null } | null;
}

type ConfirmAction =
  | { kind: 'reject_request'; id: string; label: string }
  | { kind: 'merge_colleges'; sourceId: string; targetId: string; label: string }
  | { kind: 'revoke_rep'; id: string; label: string };

export function AdminCollegesClient() {
  const [colleges, setColleges] = useState<CollegeRow[]>([]);
  const [requests, setRequests] = useState<CollegeRequestRow[]>([]);
  const [representatives, setRepresentatives] = useState<CollegeRepRow[]>([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [collegeSearch, setCollegeSearch] = useState('');

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [state, setState] = useState('Madhya Pradesh');
  const [city, setCity] = useState('');
  const [collegeType, setCollegeType] = useState('Engineering Institute');
  const [websiteUrl, setWebsiteUrl] = useState('');

  const [mergeSource, setMergeSource] = useState('');
  const [mergeTarget, setMergeTarget] = useState('');

  const [confirmState, setConfirmState] = useState<ConfirmAction | null>(null);
  const [confirmReason, setConfirmReason] = useState('');
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const showToast = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4000);
  };

  const applyPayload = (json: {
    colleges?: CollegeRow[];
    requests?: CollegeRequestRow[];
    representatives?: CollegeRepRow[];
    isSuperAdmin?: boolean;
    schemaMissing?: boolean;
    requestsError?: string | null;
  }) => {
    setColleges(json.colleges ?? []);
    setRequests(json.requests ?? []);
    setRepresentatives(json.representatives ?? []);
    setIsSuperAdmin(Boolean(json.isSuperAdmin));
    setSchemaMissing(Boolean(json.schemaMissing));
    if (json.requestsError) {
      setLoadError(`College requests warning: ${json.requestsError}`);
    }
  };

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/admin/colleges', { cache: 'no-store' });
      const json = (await res.json()) as {
        colleges?: CollegeRow[];
        requests?: CollegeRequestRow[];
        representatives?: CollegeRepRow[];
        isSuperAdmin?: boolean;
        schemaMissing?: boolean;
        requestsError?: string | null;
        error?: string;
      };
      if (!res.ok) {
        setLoadError(json.error || 'Could not load college directory.');
        return;
      }
      applyPayload(json);
    } catch {
      setLoadError('Network error while loading colleges. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/admin/colleges', { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json()) as {
          colleges?: CollegeRow[];
          requests?: CollegeRequestRow[];
          representatives?: CollegeRepRow[];
          isSuperAdmin?: boolean;
          schemaMissing?: boolean;
          requestsError?: string | null;
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setLoadError(json.error || 'Could not load college directory.');
          return;
        }
        applyPayload(json);
      })
      .catch(() => {
        if (active) setLoadError('Network error while loading colleges. Please retry.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredColleges = useMemo(() => {
    const q = collegeSearch.trim().toLowerCase();
    if (!q) return colleges;
    return colleges.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.short_name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q),
    );
  }, [collegeSearch, colleges]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/admin/colleges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, name, shortName, state, city, collegeType, websiteUrl }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error || 'Could not add college.', 'err');
        return;
      }
      setCode('');
      setName('');
      setShortName('');
      setCity('');
      setWebsiteUrl('');
      showToast('College added to directory.');
      await load();
    } catch {
      showToast('Network error while creating college.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveRequest = async (requestId: string) => {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/colleges', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve_request', requestId }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error || 'Could not approve request.', 'err');
        return;
      }
      showToast('College request approved and seeded with default branches.');
      await load();
    } catch {
      showToast('Network error while approving request.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const executeConfirm = async () => {
    if (!confirmState) return;
    setBusy(true);
    setConfirmError(null);
    try {
      const payload =
        confirmState.kind === 'reject_request'
          ? { action: 'reject_request', requestId: confirmState.id, reviewNote: confirmReason }
          : confirmState.kind === 'merge_colleges'
            ? {
                action: 'merge_colleges',
                sourceCollegeId: confirmState.sourceId,
                targetCollegeId: confirmState.targetId,
              }
            : { action: 'revoke_rep', repId: confirmState.id, reviewNote: confirmReason };

      const res = await fetch('/api/admin/colleges', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setConfirmError(json.error || 'Action failed.');
        return;
      }
      setConfirmState(null);
      setConfirmReason('');
      if (confirmState.kind === 'merge_colleges') {
        setMergeSource('');
        setMergeTarget('');
        showToast('Duplicate college merged successfully.');
      } else if (confirmState.kind === 'reject_request') {
        showToast('College request rejected.');
      } else {
        showToast('College representative revoked.');
      }
      await load();
    } catch {
      setConfirmError('Network error while applying action.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="status"
          className={`fixed right-5 bottom-6 z-50 rounded-full border px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-xl ${
            toast.type === 'err'
              ? 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300'
              : 'border-[var(--accent-border)] bg-[var(--glass-surface-strong)] text-[var(--text-primary)]'
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-medium text-[var(--text-primary)]">
            College Directory &amp; Requests
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Review missing-college submissions, manage active college representatives, and maintain
            clean directory records.
          </p>
        </div>
        <LiquidButton
          variant="secondary"
          size="sm"
          disabled={loading}
          onClick={() => void load()}
          className="rounded-full"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </LiquidButton>
      </div>

      {schemaMissing && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
          Apply <code>0014_all_india_network.sql</code> to enable college request approvals &amp; merges.
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-full border border-current/30 px-3 py-1 font-semibold hover:bg-red-500/10"
          >
            Retry
          </button>
        </div>
      )}

      {/* Pending College Requests */}
      <div className="liquid-card p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Pending Requests ({requests.filter((r) => r.status === 'pending').length})
        </h2>
        <div className="mt-3 space-y-2.5">
          {loading ? (
            <div className="space-y-2">
              <div className="liquid-skeleton h-14 rounded-xl" />
              <div className="liquid-skeleton h-14 rounded-xl" />
            </div>
          ) : requests.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No college addition requests yet.</p>
          ) : (
            requests.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">{r.college_name}</p>
                  <p className="text-[var(--text-secondary)]">
                    {r.city}, {r.state} · {r.college_type} · Status: {r.status}
                  </p>
                  {r.supporting_info && (
                    <p className="mt-0.5 text-[var(--text-muted)]">{r.supporting_info}</p>
                  )}
                </div>
                {r.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleApproveRequest(r.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                    >
                      <Check className="h-3 w-3" /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setConfirmError(null);
                        setConfirmReason('');
                        setConfirmState({
                          kind: 'reject_request',
                          id: r.id,
                          label: r.college_name,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-red-500/40 px-3 py-1.5 text-[11px] font-semibold text-red-600 transition-colors hover:bg-red-500/10 disabled:opacity-60 dark:text-red-300"
                    >
                      <X className="h-3 w-3" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add College + Merge Duplicates (Super Admin Only) */}
      {isSuperAdmin ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form onSubmit={(e) => void handleCreate(e)} className="liquid-card space-y-3 p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <PlusCircle className="h-4 w-4 text-[var(--accent)]" /> Add New College
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (e.g. MANIT-BPL)" className="liquid-input h-9 px-3 text-xs" />
              <input required value={shortName} onChange={(e) => setShortName(e.target.value)} placeholder="Short Name" className="liquid-input h-9 px-3 text-xs" />
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Official Name" className="liquid-input col-span-2 h-9 px-3 text-xs" />
              <select value={state} onChange={(e) => setState(e.target.value)} className="liquid-input h-9 px-3 text-xs">
                {INDIA_STATES_AND_UTS.map((s) => (
                  <option key={s.code} value={s.name}>{s.name}</option>
                ))}
              </select>
              <input required value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="liquid-input h-9 px-3 text-xs" />
              <select value={collegeType} onChange={(e) => setCollegeType(e.target.value)} className="liquid-input h-9 px-3 text-xs">
                {COLLEGE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <input value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://college.ac.in (optional)" className="liquid-input h-9 px-3 text-xs" />
            </div>
            <LiquidButton type="submit" variant="primary" size="sm" loading={busy} className="rounded-full">
              Add College
            </LiquidButton>
          </form>

          <div className="liquid-card space-y-3 p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Merge className="h-4 w-4 text-[var(--accent)]" /> Merge Duplicate Colleges
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Reassigns student profiles and discussions from duplicate record to primary record.
            </p>
            <select value={mergeSource} onChange={(e) => setMergeSource(e.target.value)} className="liquid-input h-9 w-full px-3 text-xs">
              <option value="">Duplicate source college...</option>
              {colleges.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.city})</option>
              ))}
            </select>
            <select value={mergeTarget} onChange={(e) => setMergeTarget(e.target.value)} className="liquid-input h-9 w-full px-3 text-xs">
              <option value="">Target primary college...</option>
              {colleges.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.city})</option>
              ))}
            </select>
            <LiquidButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={!mergeSource || !mergeTarget || mergeSource === mergeTarget || busy}
              onClick={() => {
                const src = colleges.find((c) => c.id === mergeSource)?.name || 'Source';
                const tgt = colleges.find((c) => c.id === mergeTarget)?.name || 'Target';
                setConfirmError(null);
                setConfirmReason('');
                setConfirmState({
                  kind: 'merge_colleges',
                  sourceId: mergeSource,
                  targetId: mergeTarget,
                  label: `${src} → ${tgt}`,
                });
              }}
              className="rounded-full"
            >
              Merge Duplicate
            </LiquidButton>
          </div>
        </div>
      ) : (
        <div className="liquid-card p-4 text-xs text-[var(--text-secondary)]">
          Adding, updating, merging colleges, and managing official college representatives are
          restricted to Super Admin.
        </div>
      )}

      {/* Active College Representatives */}
      <div className="liquid-card p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <ShieldCheck className="h-4 w-4 text-[var(--accent)]" /> Active College Representatives ({representatives.length})
        </h2>
        {representatives.length === 0 ? (
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            No active college representatives assigned yet.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[var(--glass-stroke)]/50 text-xs">
            {representatives.map((rep) => (
              <div key={rep.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">
                    {rep.profiles?.full_name || rep.user_id}{' '}
                    {rep.profiles?.username ? `(@${rep.profiles.username})` : ''}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    {rep.title} · {rep.colleges?.short_name || 'College'} ·{' '}
                    {rep.branches?.name ? `Branch: ${rep.branches.name}` : 'College-wide'}
                  </p>
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setConfirmError(null);
                      setConfirmReason('');
                      setConfirmState({
                        kind: 'revoke_rep',
                        id: rep.id,
                        label: rep.profiles?.full_name || rep.user_id,
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-red-500/35 px-3 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-500/10 dark:text-red-300"
                  >
                    <Trash2 className="h-3 w-3" /> Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Directory List */}
      <div className="liquid-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Building2 className="h-4 w-4 text-[var(--accent)]" /> All Colleges ({filteredColleges.length} / {colleges.length})
          </h2>
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
            <input
              type="search"
              value={collegeSearch}
              onChange={(e) => setCollegeSearch(e.target.value)}
              placeholder="Search name, code, city, state..."
              className="liquid-input h-9 pr-3 pl-8 text-xs"
            />
          </div>
        </div>
        {loading ? (
          <div className="mt-3 space-y-2">
            <div className="liquid-skeleton h-10 rounded-xl" />
            <div className="liquid-skeleton h-10 rounded-xl" />
            <div className="liquid-skeleton h-10 rounded-xl" />
          </div>
        ) : filteredColleges.length === 0 ? (
          <p className="mt-4 text-center text-xs text-[var(--text-muted)]">
            No colleges match your search.
          </p>
        ) : (
          <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-[var(--glass-stroke)]/50 text-xs">
            {filteredColleges.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">{c.name}</p>
                  <p className="text-[var(--text-secondary)]">
                    {c.code} · {c.city}, {c.state} · {c.college_type || 'Institute'}
                  </p>
                </div>
                <span className="rounded-full bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                  {c.is_active ? c.approval_status || 'active' : 'inactive'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <AdminConfirmModal
        open={Boolean(confirmState)}
        title={
          confirmState?.kind === 'merge_colleges'
            ? 'Merge Duplicate Colleges?'
            : confirmState?.kind === 'revoke_rep'
              ? 'Revoke Representative Access?'
              : 'Reject College Request?'
        }
        description={
          confirmState?.kind === 'merge_colleges'
            ? `This will move profiles and discussions from duplicate college into primary college (${confirmState.label}) and mark the source inactive.`
            : confirmState?.kind === 'revoke_rep'
              ? `Remove active official college representative authority from ${confirmState.label}.`
              : `Reject submission for ${confirmState?.label ?? ''}.`
        }
        confirmLabel={
          confirmState?.kind === 'merge_colleges'
            ? 'Confirm Merge'
            : confirmState?.kind === 'revoke_rep'
              ? 'Revoke Access'
              : 'Reject Request'
        }
        destructive
        busy={busy}
        reasonRequired={confirmState?.kind === 'reject_request'}
        reasonValue={confirmReason}
        onReasonChange={confirmState?.kind === 'merge_colleges' ? undefined : setConfirmReason}
        errorMessage={confirmError}
        onCancel={() => !busy && setConfirmState(null)}
        onConfirm={() => void executeConfirm()}
      />
    </div>
  );
}
