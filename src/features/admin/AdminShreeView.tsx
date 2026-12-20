'use client';

import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Clock,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AdminHorizontalBarList } from '@/components/admin/AdminCharts';
import { ShreeBrandLogo } from '@/components/shree/ShreeBrandLogo';
import { LiquidButton } from '@/components/ui/LiquidButton';
import { cn } from '@/lib/utils';
import type { ShreeAdminAnalyticsBundle } from '@/types/shree';

export function AdminShreeView({
  initialData,
  isSuperAdmin = false,
}: {
  initialData: ShreeAdminAnalyticsBundle;
  isSuperAdmin?: boolean;
}) {
  const [data, setData] = useState<ShreeAdminAnalyticsBundle>(initialData);
  const [shreeEnabled, setShreeEnabled] = useState(initialData.config.shreeEnabled);
  const [welcomeMessage, setWelcomeMessage] = useState(initialData.config.welcomeMessage);
  const [prompts, setPrompts] = useState<string[]>(initialData.config.suggestedPrompts);
  const [newPrompt, setNewPrompt] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/admin/shree', { cache: 'no-store' });
      const json = (await res.json()) as ShreeAdminAnalyticsBundle & { error?: string };
      if (!res.ok) {
        setToast({ type: 'err', text: json.error || 'Could not refresh SHREE AI metrics.' });
        return;
      }
      setData(json);
      setShreeEnabled(json.config.shreeEnabled);
      setWelcomeMessage(json.config.welcomeMessage);
      setPrompts(json.config.suggestedPrompts);
    } catch {
      setToast({ type: 'err', text: 'Network error while refreshing SHREE AI metrics.' });
    } finally {
      setRefreshing(false);
    }
  };

  const addPrompt = () => {
    const clean = newPrompt.trim();
    if (clean.length < 3 || prompts.length >= 8) return;
    setPrompts((prev) => [...prev, clean]);
    setNewPrompt('');
  };

  const updatePrompt = (index: number, value: string) => {
    setPrompts((prev) => prev.map((p, idx) => (idx === index ? value : p)));
  };

  const removePrompt = (index: number) => {
    if (prompts.length <= 1) return;
    setPrompts((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/shree', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shreeEnabled,
          welcomeMessage: welcomeMessage.trim(),
          suggestedPrompts: prompts.map((p) => p.trim()).filter((p) => p.length >= 3),
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setToast({ type: 'err', text: json.error || 'Failed to save SHREE AI settings.' });
        return;
      }
      setToast({ type: 'ok', text: json.message || 'SHREE settings saved.' });
      await handleRefresh();
    } catch {
      setToast({ type: 'err', text: 'Network error while updating SHREE AI settings.' });
    } finally {
      setSaving(false);
    }
  };

  const dailyBars = data.dailyUsage.map((d) => ({
    key: d.date,
    label: d.label,
    value: d.requests,
    secondaryText: `${d.requests} req · ${d.errors} err`,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShreeBrandLogo size="md" />
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
              Official Study Companion Governance
            </p>
            <h2 className="font-serif text-2xl font-normal text-[var(--text-primary)]">
              SHREE AI Configuration &amp; Aggregate Telemetry
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toast && (
            <div
              role="status"
              className={cn(
                'flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium',
                toast.type === 'err'
                  ? 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300'
                  : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
              )}
            >
              <span>{toast.text}</span>
              <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notification">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <LiquidButton
            type="button"
            variant="secondary"
            size="sm"
            loading={refreshing}
            onClick={handleRefresh}
            className="rounded-full"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
            <span>Refresh</span>
          </LiquidButton>
        </div>
      </div>

      {/* Privacy Guarantee Notice */}
      <div className="liquid-panel flex items-center gap-3 border border-[var(--accent-border)] px-4 py-3 text-xs text-[var(--text-secondary)]">
        <Lock className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <span>
          Privacy-preserving design: Administrators can toggle SHREE, edit prompts, and inspect
          non-content telemetry (counts, latency, error codes). Private student conversations are
          strictly locked by RLS to each student owner and are never displayed here.
        </span>
      </div>

      {/* Provider Health & Aggregate Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="liquid-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            AI Provider Status
          </p>
          <p className="mt-2 text-lg font-semibold text-[var(--text-primary)]">
            {data.config.aiConfigured ? data.config.providerLabel : 'Not Configured'}
          </p>
          <p className="mt-1 font-mono text-[11px] text-[var(--accent)]">
            Model: {data.config.modelName}
          </p>
        </div>

        <div className="liquid-card p-5">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="font-mono text-[10px] uppercase tracking-wider">Total Requests</span>
            <Activity className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-serif text-3xl text-[var(--text-primary)]">
            {data.metrics.totalRequests}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Success rate: {data.metrics.successRatePercent}%
          </p>
        </div>

        <div className="liquid-card p-5">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="font-mono text-[10px] uppercase tracking-wider">Avg Latency</span>
            <Clock className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-serif text-3xl text-[var(--text-primary)]">
            {data.metrics.avgLatencyMs}ms
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Rate limits: {data.metrics.rateLimitedRequests}
          </p>
        </div>

        <div className="liquid-card p-5">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="font-mono text-[10px] uppercase tracking-wider">Resource Matches</span>
            <BookOpen className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-serif text-3xl text-[var(--text-primary)]">
            {data.metrics.totalResourceMatches}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Approved materials cited
          </p>
        </div>

        <div className="liquid-card p-5">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="font-mono text-[10px] uppercase tracking-wider">Student Users</span>
            <Users className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-serif text-3xl text-[var(--text-primary)]">
            {data.metrics.uniqueAuthenticatedUsers}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            {data.metrics.activeConversationsCount} saved threads
          </p>
        </div>
      </div>

      {/* Configuration Editor & Daily Telemetry */}
      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleSaveConfig} className="liquid-panel space-y-5 p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h3 className="font-serif text-xl font-normal text-[var(--text-primary)]">
                SHREE Controls &amp; Prompts
              </h3>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-xs">
            <div>
              <p className="font-semibold text-[var(--text-primary)]">Enable SHREE AI Platform-Wide</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                Show floating launcher and allow student queries at `/ai-assistant`.
              </p>
            </div>
            <input
              type="checkbox"
              checked={shreeEnabled}
              onChange={(e) => setShreeEnabled(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
              Welcome Message
            </label>
            <textarea
              rows={4}
              required
              minLength={10}
              maxLength={600}
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              className="liquid-input p-3 text-xs leading-relaxed"
            />
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              Suggested Prompts ({prompts.length}/8)
            </label>

            <div className="space-y-2">
              {prompts.map((prompt, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={prompt}
                    maxLength={80}
                    onChange={(e) => updatePrompt(index, e.target.value)}
                    className="liquid-input flex-1 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={prompts.length <= 1}
                    onClick={() => removePrompt(index)}
                    aria-label="Remove prompt"
                    className="rounded-xl border border-red-500/25 bg-red-500/10 p-2 text-red-600 disabled:opacity-40 dark:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            {prompts.length < 8 && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newPrompt}
                  maxLength={80}
                  onChange={(e) => setNewPrompt(e.target.value)}
                  placeholder="Add new suggested prompt..."
                  className="liquid-input flex-1 px-3 py-2 text-xs"
                />
                <LiquidButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addPrompt}
                  className="rounded-full"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add</span>
                </LiquidButton>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {!isSuperAdmin && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <Lock className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                Read-only — Super Admin required to save SHREE AI settings.
              </span>
            )}
            <LiquidButton
              type="submit"
              variant="primary"
              size="md"
              loading={saving}
              disabled={!isSuperAdmin || saving}
              className="ml-auto rounded-full"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>Save SHREE Configuration</span>
            </LiquidButton>
          </div>
        </form>

        <div className="space-y-6 lg:col-span-5">
          <AdminHorizontalBarList
            title="7-Day Request Volume"
            subtitle="Aggregate daily requests across public and student sessions."
            items={dailyBars}
            emptyLabel="No SHREE requests logged over the past 7 days yet."
          />

          <div className="liquid-panel p-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <h3 className="font-serif text-xl font-normal text-[var(--text-primary)]">
                Error &amp; Performance Breakdown
              </h3>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Errors recorded: {data.metrics.errorRequests} upstream · {data.metrics.unconfiguredRequests}{' '}
              unconfigured
            </p>

            <div className="mt-4 space-y-2">
              {data.errorBreakdown.length === 0 ? (
                <p className="rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 text-center text-xs text-[var(--text-secondary)]">
                  Zero recorded error events.
                </p>
              ) : (
                data.errorBreakdown.map((err) => (
                  <div
                    key={err.errorCode}
                    className="flex items-center justify-between rounded-xl border border-amber-500/25 bg-amber-500/8 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {err.errorCode}
                    </span>
                    <span className="font-mono text-amber-700 dark:text-amber-300">
                      {err.count} events
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
