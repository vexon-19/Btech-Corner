'use client';

import React, { useMemo, useState } from 'react';
import {
  Archive,
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe2,
  ImagePlus,
  Loader2,
  MapPin,
  Pencil,
  PlusCircle,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { CampusEventItem, EventTimeframeFilter } from '@/lib/events-opportunities';
import type { StateOption } from '@/types/auth';
import { cn } from '@/lib/utils';

const EVENT_TYPES = [
  { id: 'all', label: 'All Categories' },
  { id: 'hackathon', label: 'Hackathons' },
  { id: 'workshop', label: 'Workshops' },
  { id: 'fest', label: 'College Fests' },
  { id: 'competition', label: 'Competitions' },
  { id: 'seminar', label: 'Seminars' },
  { id: 'tech_event', label: 'Tech Events' },
] as const;

interface EventsClientProps {
  initialItems: CampusEventItem[];
  initialError?: string | null;
  states: StateOption[];
  allowedColleges: { id: string; name: string; shortName: string; city: string; state: string }[];
  allowedBranches: { id: string; collegeId: string; name: string; shortName: string }[];
  isAuthenticated: boolean;
  viewerCollegeName: string | null;
  permissions: {
    canCreate: boolean;
    isSuperAdmin: boolean;
    isCollegeRep: boolean;
    repCollegeId: string | null;
    repBranchId: string | null;
    repTitle: string | null;
  };
  schemaMissing: boolean;
}

function formatEventDateRange(startIso: string, endIso: string | null): string {
  try {
    const fmtDate = new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
    const fmtTime = new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
    const start = new Date(startIso);
    const base = `${fmtDate.format(start)} · ${fmtTime.format(start)}`;
    if (!endIso) return base;
    const end = new Date(endIso);
    if (Number.isNaN(end.getTime())) return base;
    const sameDay = fmtDate.format(start) === fmtDate.format(end);
    return sameDay ? `${base} – ${fmtTime.format(end)}` : `${base} to ${fmtDate.format(end)}`;
  } catch {
    return startIso.slice(0, 10);
  }
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function StatusPill({ status }: { status: CampusEventItem['status'] }) {
  if (status === 'draft') {
    return (
      <span className="rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-300">
        Draft
      </span>
    );
  }
  if (status === 'cancelled') {
    return (
      <span className="rounded-full border border-red-500/35 bg-red-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-red-700 dark:text-red-300">
        Cancelled
      </span>
    );
  }
  if (status === 'archived') {
    return (
      <span className="rounded-full border border-slate-500/35 bg-slate-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-700 dark:text-slate-300">
        Archived
      </span>
    );
  }
  return null;
}

export function EventsClient({
  initialItems,
  initialError = null,
  states,
  allowedColleges,
  allowedBranches,
  isAuthenticated,
  viewerCollegeName,
  permissions,
  schemaMissing,
}: EventsClientProps) {
  const [items, setItems] = useState<CampusEventItem[]>(initialItems);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [toast, setToast] = useState<string | null>(null);

  const [timeframe, setTimeframe] = useState<EventTimeframeFilter>('upcoming');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'college' | 'india'>('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [stateFilter, setStateFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Create / Edit modal state (mounted strictly when permissions.canCreate)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState('hackathon');
  const [organizerName, setOrganizerName] = useState('');
  const [visibility, setVisibility] = useState<'college' | 'india'>('college');
  const [collegeId, setCollegeId] = useState<string>(
    permissions.repCollegeId || allowedColleges[0]?.id || '',
  );
  const [branchId, setBranchId] = useState<string>(permissions.repBranchId || '');
  const [stateName, setStateName] = useState<string>(
    allowedColleges[0]?.state || states[0]?.name || 'Madhya Pradesh',
  );
  const [cityName, setCityName] = useState<string>(allowedColleges[0]?.city || '');
  const [mode, setMode] = useState<'in_person' | 'online' | 'hybrid'>('in_person');
  const [venue, setVenue] = useState('');
  const [startAtLocal, setStartAtLocal] = useState('');
  const [endAtLocal, setEndAtLocal] = useState('');
  const [deadline, setDeadline] = useState('');
  const [registrationUrl, setRegistrationUrl] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'draft' | 'published'>('published');
  const [posterPath, setPosterPath] = useState<string | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const fetchEvents = async (opts: {
    nextTimeframe: EventTimeframeFilter;
    nextScope: 'all' | 'college' | 'india';
    nextType: string;
    nextState: string;
  }) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({ timeframe: opts.nextTimeframe });
      if (opts.nextScope !== 'all') qs.set('scope', opts.nextScope);
      if (opts.nextType !== 'all') qs.set('type', opts.nextType);
      if (opts.nextState !== 'all') qs.set('state', opts.nextState);
      const res = await fetch(`/api/events?${qs.toString()}`, { cache: 'no-store' });
      const json = (await res.json()) as {
        items?: CampusEventItem[];
        error?: string | null;
      };
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not load events.');
        return;
      }
      setItems(json.items ?? []);
    } catch {
      setErrorMsg('Network error loading events.');
    } finally {
      setLoading(false);
    }
  };

  const branchOptionsForForm = useMemo(() => {
    if (!collegeId) return [];
    return allowedBranches.filter((b) => b.collegeId === collegeId);
  }, [allowedBranches, collegeId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((ev) => {
      if (typeFilter !== 'all' && ev.eventType !== typeFilter) return false;
      if (stateFilter !== 'all' && ev.stateName !== stateFilter) return false;
      if (scopeFilter !== 'all' && ev.visibility !== scopeFilter) return false;
      if (q) {
        return (
          ev.title.toLowerCase().includes(q) ||
          ev.description.toLowerCase().includes(q) ||
          ev.organizerName.toLowerCase().includes(q) ||
          ev.venue.toLowerCase().includes(q) ||
          ev.cityName.toLowerCase().includes(q) ||
          ev.stateName.toLowerCase().includes(q) ||
          (ev.branchName ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, search, scopeFilter, stateFilter, typeFilter]);

  const resetForm = () => {
    const defaultCol = allowedColleges.find((c) => c.id === permissions.repCollegeId) || allowedColleges[0];
    setEditingId(null);
    setTitle('');
    setEventType('hackathon');
    setOrganizerName('');
    setVisibility('college');
    setCollegeId(defaultCol?.id || '');
    setBranchId(permissions.repBranchId || '');
    setStateName(defaultCol?.state || states[0]?.name || 'Madhya Pradesh');
    setCityName(defaultCol?.city || '');
    setMode('in_person');
    setVenue('');
    setStartAtLocal('');
    setEndAtLocal('');
    setDeadline('');
    setRegistrationUrl('');
    setDescription('');
    setStatus('published');
    setPosterPath(null);
    setPosterPreviewUrl(null);
    setFeedback(null);
  };

  const openCreateModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (ev: CampusEventItem) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setEventType(ev.eventType);
    setOrganizerName(ev.organizerName);
    setVisibility(ev.visibility);
    setCollegeId(ev.collegeId || '');
    setBranchId(ev.branchId || '');
    setStateName(ev.stateName);
    setCityName(ev.cityName);
    setMode(ev.mode as 'in_person' | 'online' | 'hybrid');
    setVenue(ev.venue);
    setStartAtLocal(toDatetimeLocalValue(ev.startAt));
    setEndAtLocal(toDatetimeLocalValue(ev.endAt));
    setDeadline(ev.deadline || '');
    setRegistrationUrl(ev.registrationUrl || '');
    setDescription(ev.description);
    setStatus(ev.status === 'draft' ? 'draft' : 'published');
    setPosterPath(ev.posterPath);
    setPosterPreviewUrl(ev.posterUrl);
    setFeedback(null);
    setModalOpen(true);
  };

  const handlePosterUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPoster(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.set('file', file);
      fd.set('visibility', permissions.isSuperAdmin ? visibility : 'college');
      if (visibility === 'college' && collegeId) fd.set('collegeId', collegeId);
      if (branchId) fd.set('branchId', branchId);
      const res = await fetch('/api/events/poster', { method: 'POST', body: fd });
      const json = (await res.json()) as { path?: string; url?: string; error?: string };
      if (!res.ok || !json.path) {
        setFeedback({ ok: false, text: json.error || 'Poster upload failed.' });
        return;
      }
      setPosterPath(json.path);
      setPosterPreviewUrl(json.url || null);
      showToast('Poster uploaded securely.');
    } catch {
      setFeedback({ ok: false, text: 'Network error uploading poster.' });
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const payload = {
        title,
        eventType,
        organizerName,
        visibility: permissions.isSuperAdmin ? visibility : 'college',
        collegeId: visibility === 'india' && permissions.isSuperAdmin ? collegeId || null : collegeId || null,
        branchId: visibility === 'india' ? null : branchId || null,
        stateName,
        cityName,
        mode,
        venue,
        posterPath,
        startAt: startAtLocal ? new Date(startAtLocal).toISOString() : '',
        endAt: endAtLocal ? new Date(endAtLocal).toISOString() : null,
        deadline: deadline || null,
        registrationUrl,
        description,
        status,
      };
      const endpoint = editingId ? `/api/events/${encodeURIComponent(editingId)}` : '/api/events';
      const res = await fetch(endpoint, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || 'Could not save event.' });
        return;
      }
      showToast(editingId ? 'Event updated.' : json.message || 'Event created.');
      setModalOpen(false);
      await fetchEvents({
        nextTimeframe: status === 'draft' ? 'draft' : timeframe,
        nextScope: scopeFilter,
        nextType: typeFilter,
        nextState: stateFilter,
      });
      if (status === 'draft') setTimeframe('draft');
    } catch {
      setFeedback({ ok: false, text: 'Network error saving event.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (ev: CampusEventItem, nextStatus: CampusEventItem['status']) => {
    const res = await fetch(`/api/events/${encodeURIComponent(ev.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      showToast(json.error || 'Action denied.');
      return;
    }
    showToast(`Event marked as ${nextStatus}.`);
    await fetchEvents({
      nextTimeframe: timeframe,
      nextScope: scopeFilter,
      nextType: typeFilter,
      nextState: stateFilter,
    });
  };

  const handleDelete = async (ev: CampusEventItem) => {
    if (!window.confirm(`Delete "${ev.title}" permanently?`)) return;
    const res = await fetch(`/api/events/${encodeURIComponent(ev.id)}`, { method: 'DELETE' });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      showToast(json.error || 'Could not delete event.');
      return;
    }
    showToast('Event deleted.');
    setItems((prev) => prev.filter((item) => item.id !== ev.id));
  };

  const timeframeTabs: { id: EventTimeframeFilter; label: string }[] = [
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'past', label: 'Past' },
    ...(permissions.canCreate
      ? ([
          { id: 'draft', label: 'Drafts' },
          { id: 'cancelled', label: 'Cancelled' },
          { id: 'archived', label: 'Archived' },
        ] as { id: EventTimeframeFilter; label: string }[])
      : []),
  ];

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="status"
          className="fixed left-4 right-4 bottom-24 z-50 rounded-full border border-[var(--accent-border)] bg-[var(--glass-surface-strong)] px-4 py-2 text-center text-xs font-medium text-[var(--text-primary)] shadow-lg backdrop-blur-xl sm:left-auto sm:right-6 sm:w-auto sm:text-left"
        >
          {toast}
        </div>
      )}

      {schemaMissing && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-300">
          Events RBAC database migration <code>0016_events_rbac.sql</code> is pending.
        </div>
      )}

      {permissions.canCreate && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
          <span>
            <strong>{permissions.isSuperAdmin ? 'Super Admin Mode' : permissions.repTitle || 'College Representative'}:</strong>{' '}
            {permissions.isSuperAdmin
              ? 'You can create and manage events across all colleges and All-India.'
              : permissions.repBranchId
                ? 'You can create and manage events for your authorized branch only.'
                : 'You can create and manage events for your authorized college.'}
          </span>
        </div>
      )}

      <div className="liquid-card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-1">
            {timeframeTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTimeframe(t.id);
                  void fetchEvents({
                    nextTimeframe: t.id,
                    nextScope: scopeFilter,
                    nextType: typeFilter,
                    nextState: stateFilter,
                  });
                }}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                  timeframe === t.id
                    ? 'bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] text-[var(--accent-foreground)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {permissions.canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] px-5 text-xs font-semibold text-[var(--accent-foreground)] shadow-sm"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>Create Event</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, organizer, venue, branch, city..."
              className="liquid-input h-10 w-full pr-4 pl-10 text-xs sm:text-sm"
            />
          </div>

          {isAuthenticated && (
            <select
              value={scopeFilter}
              onChange={(e) => {
                const next = e.target.value as 'all' | 'college' | 'india';
                setScopeFilter(next);
                void fetchEvents({
                  nextTimeframe: timeframe,
                  nextScope: next,
                  nextType: typeFilter,
                  nextState: stateFilter,
                });
              }}
              aria-label="Filter by scope"
              className="liquid-input h-10 px-3 text-xs"
            >
              <option value="all">All Eligible</option>
              <option value="college">{viewerCollegeName || 'My College'}</option>
              <option value="india">All India</option>
            </select>
          )}

          <select
            value={stateFilter}
            onChange={(e) => {
              const next = e.target.value;
              setStateFilter(next);
              void fetchEvents({
                nextTimeframe: timeframe,
                nextScope: scopeFilter,
                nextType: typeFilter,
                nextState: next,
              });
            }}
            aria-label="Filter by state"
            className="liquid-input h-10 px-3 text-xs"
          >
            <option value="all">All States</option>
            {states.map((s) => (
              <option key={s.code} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {EVENT_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTypeFilter(t.id);
                void fetchEvents({
                  nextTimeframe: timeframe,
                  nextScope: scopeFilter,
                  nextType: t.id,
                  nextState: stateFilter,
                });
              }}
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

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-xs text-red-700 dark:text-red-300"
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="liquid-card flex items-center justify-center gap-2 p-12 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
          <span>Loading events...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="liquid-card p-10 text-center">
          <Calendar className="mx-auto h-8 w-8 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-xl font-medium text-[var(--text-primary)]">
            No {timeframe === 'all' ? '' : timeframe} events found
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {timeframe === 'upcoming'
              ? 'Official college and All-India events will appear here once published.'
              : 'Try switching category, scope, or date filters.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((ev) => (
            <article key={ev.id} className="liquid-card flex flex-col justify-between overflow-hidden">
              <div>
                {ev.posterUrl && (
                  <div className="aspect-[16/9] w-full overflow-hidden border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ev.posterUrl}
                      alt={`${ev.title} poster`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
                <div className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent)]">
                        {ev.eventType.replace('_', ' ')}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2 py-0.5 text-[var(--text-secondary)]">
                        {ev.visibility === 'india' ? (
                          <>
                            <Globe2 className="h-3 w-3" aria-hidden="true" />
                            All India
                          </>
                        ) : (
                          <>
                            <Building2 className="h-3 w-3" aria-hidden="true" />
                            {ev.branchName || ev.collegeName || 'College'}
                          </>
                        )}
                      </span>
                      <StatusPill status={ev.status} />
                    </div>
                    <span className="text-[var(--text-muted)]">{ev.mode.replace('_', ' ')}</span>
                  </div>

                  <h3 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
                    {ev.title}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
                    By {ev.organizerName}
                    {ev.collegeName ? ` · ${ev.collegeName}` : ''}
                  </p>
                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {ev.description}
                  </p>

                  <div className="mt-3 space-y-1 text-xs text-[var(--text-muted)]">
                    <p className="flex items-start gap-1.5">
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                      <span>{formatEventDateRange(ev.startAt, ev.endAt)}</span>
                    </p>
                    <p className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                      <span>
                        {[ev.venue, ev.cityName, ev.stateName].filter(Boolean).join(', ')}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)]/40 p-4">
                {ev.registrationUrl && ev.status === 'published' && (
                  <a
                    href={ev.registrationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)] transition hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)]"
                  >
                    <span>Register / Details</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}

                {ev.canManage && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(ev)}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--accent)]"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" /> Edit
                    </button>
                    {ev.status !== 'published' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(ev, 'published')}
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Publish
                      </button>
                    )}
                    {ev.status === 'published' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(ev, 'cancelled')}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
                      >
                        <Ban className="h-3 w-3" aria-hidden="true" /> Cancel
                      </button>
                    )}
                    {ev.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(ev, 'archived')}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-stroke)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]"
                      >
                        <Archive className="h-3 w-3" aria-hidden="true" /> Archive
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(ev)}
                      className="inline-flex items-center gap-1 rounded-full border border-red-500/35 px-2.5 py-1 text-[11px] font-semibold text-red-600 dark:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" /> Delete
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {permissions.canCreate && modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="liquid-panel-strong max-h-[90vh] w-full max-w-2xl space-y-3.5 overflow-y-auto rounded-3xl p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-medium">
                {editingId ? 'Edit Official Event' : 'Create Official Event'}
              </h2>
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Event Title"
                className="liquid-input h-10 w-full px-3 text-xs sm:col-span-2"
              />

              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="liquid-input h-10 px-3 text-xs"
              >
                {EVENT_TYPES.filter((t) => t.id !== 'all').map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>

              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'in_person' | 'online' | 'hybrid')}
                className="liquid-input h-10 px-3 text-xs"
              >
                <option value="in_person">In-Person</option>
                <option value="online">Online</option>
                <option value="hybrid">Hybrid</option>
              </select>

              <div>
                <label className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                  Visibility
                </label>
                <select
                  value={permissions.isSuperAdmin ? visibility : 'college'}
                  disabled={!permissions.isSuperAdmin || Boolean(editingId && !permissions.isSuperAdmin)}
                  onChange={(e) => setVisibility(e.target.value as 'college' | 'india')}
                  className="liquid-input h-10 w-full px-3 text-xs disabled:opacity-70"
                >
                  <option value="college">College Only</option>
                  {permissions.isSuperAdmin && <option value="india">All India</option>}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
                  className="liquid-input h-10 w-full px-3 text-xs"
                >
                  <option value="published">Published (Visible now)</option>
                  <option value="draft">Draft (Hidden from students)</option>
                </select>
              </div>

              {visibility === 'college' && (
                <>
                  <div>
                    <label className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                      College
                    </label>
                    <select
                      value={collegeId}
                      disabled={!permissions.isSuperAdmin || Boolean(editingId)}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setCollegeId(nextId);
                        setBranchId('');
                        const c = allowedColleges.find((col) => col.id === nextId);
                        if (c) {
                          setStateName(c.state);
                          setCityName(c.city);
                        }
                      }}
                      className="liquid-input h-10 w-full px-3 text-xs disabled:opacity-70"
                    >
                      {allowedColleges.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.shortName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                      Branch Scope
                    </label>
                    <select
                      value={branchId}
                      disabled={Boolean(permissions.repBranchId)}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="liquid-input h-10 w-full px-3 text-xs disabled:opacity-70"
                    >
                      {!permissions.repBranchId && <option value="">College-wide (All branches)</option>}
                      {branchOptionsForForm.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.shortName} — {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <input
                type="text"
                required
                value={organizerName}
                onChange={(e) => setOrganizerName(e.target.value)}
                placeholder="Organizer / Club / Department"
                className="liquid-input h-10 px-3 text-xs sm:col-span-2"
              />

              <select
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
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
                value={cityName}
                onChange={(e) => setCityName(e.target.value)}
                placeholder="City"
                className="liquid-input h-10 px-3 text-xs"
              />

              <input
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Venue / Auditorium / Online platform"
                className="liquid-input h-10 px-3 text-xs sm:col-span-2"
              />

              <div>
                <label className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                  Start Date &amp; Time *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={startAtLocal}
                  onChange={(e) => setStartAtLocal(e.target.value)}
                  className="liquid-input h-10 w-full px-3 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                  End Date &amp; Time (optional)
                </label>
                <input
                  type="datetime-local"
                  value={endAtLocal}
                  onChange={(e) => setEndAtLocal(e.target.value)}
                  className="liquid-input h-10 w-full px-3 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                  Registration Deadline (optional)
                </label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="liquid-input h-10 w-full px-3 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-medium text-[var(--text-muted)]">
                  Registration URL (optional)
                </label>
                <input
                  type="url"
                  value={registrationUrl}
                  onChange={(e) => setRegistrationUrl(e.target.value)}
                  placeholder="https://..."
                  className="liquid-input h-10 w-full px-3 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                  <ImagePlus className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                  Event Poster (private storage, max 5 MB)
                </span>
                <label className="cursor-pointer rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent)]">
                  {uploadingPoster ? 'Uploading...' : posterPath ? 'Replace Poster' : 'Upload Poster'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingPoster}
                    className="sr-only"
                    onChange={(e) => void handlePosterUpload(e.target.files?.[0])}
                  />
                </label>
              </div>
              {posterPreviewUrl && (
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={posterPreviewUrl}
                    alt="Event poster preview"
                    className="h-16 w-28 rounded-lg border border-[var(--glass-stroke)] object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPosterPath(null);
                      setPosterPreviewUrl(null);
                    }}
                    className="text-[11px] text-red-600 hover:underline dark:text-red-400"
                  >
                    Remove poster
                  </button>
                </div>
              )}
            </div>

            <textarea
              rows={3}
              required
              minLength={20}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Event details, schedule, prizes, eligibility..."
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
                disabled={busy || uploadingPoster}
                className="rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-foreground)] disabled:opacity-50"
              >
                {busy ? 'Saving...' : editingId ? 'Save Changes' : status === 'published' ? 'Publish Event' : 'Save Draft'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
