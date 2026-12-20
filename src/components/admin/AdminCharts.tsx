'use client';

import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { EDITORIAL_EASE } from '@/components/ui/MotionPrimitives';
import { cn } from '@/lib/utils';
import type { AdminTimeSeriesPoint } from '@/types/admin';

type MetricKey = 'registrations' | 'uploads' | 'downloads' | 'communityActivity';

const METRIC_META: Record<MetricKey, { label: string; colorClass: string; stroke: string }> = {
  registrations: {
    label: 'Registrations',
    colorClass: 'bg-sky-500',
    stroke: '#38BDF8',
  },
  uploads: {
    label: 'Resource Uploads',
    colorClass: 'bg-indigo-500',
    stroke: '#6366F1',
  },
  downloads: {
    label: 'Downloads',
    colorClass: 'bg-violet-500',
    stroke: '#8B5CF6',
  },
  communityActivity: {
    label: 'Community Posts & Replies',
    colorClass: 'bg-emerald-500',
    stroke: '#10B981',
  },
};

export function AdminActivityChart({
  series,
  title = 'Platform Activity Trends',
  subtitle = 'Real time-bucketed telemetry across student registrations, uploads, downloads, and community dialogue.',
}: {
  series: AdminTimeSeriesPoint[];
  title?: string;
  subtitle?: string;
}) {
  const [selectedMetric, setSelectedMetric] = useState<MetricKey>('registrations');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const meta = METRIC_META[selectedMetric];
  const values = series.map((pt) => pt[selectedMetric]);
  const maxValue = Math.max(1, ...values);

  const svgWidth = 680;
  const svgHeight = 220;
  const padX = 28;
  const padY = 20;
  const chartW = svgWidth - padX * 2;
  const chartH = svgHeight - padY * 2;

  const coords = series.map((pt, idx) => {
    const x =
      series.length <= 1 ? padX + chartW / 2 : padX + (idx / (series.length - 1)) * chartW;
    const y = padY + chartH - (pt[selectedMetric] / maxValue) * chartH;
    return { x, y, pt };
  });

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `M ${coords[0].x.toFixed(1)},${(padY + chartH).toFixed(1)} ` +
        coords.map((c) => `L ${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ') +
        ` L ${coords[coords.length - 1].x.toFixed(1)},${(padY + chartH).toFixed(1)} Z`
      : '';

  const totalInMetric = values.reduce((acc, v) => acc + v, 0);

  return (
    <div className="liquid-card p-6 sm:p-7">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--glass-stroke)] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--accent)]">
            Live Telemetry
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[var(--text-primary)]">
            {title}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{subtitle}</p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Chart metrics">
          {(Object.keys(METRIC_META) as MetricKey[]).map((key) => {
            const active = selectedMetric === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedMetric(key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider transition-all',
                  active
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                    : 'border-[var(--glass-stroke)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', METRIC_META[key].colorClass)} />
                <span>{METRIC_META[key].label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {series.length > 0 ? (
        <div className="mt-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>
              Selected series total:{' '}
              <strong className="font-mono text-[var(--text-primary)]">{totalInMetric}</strong>
            </span>
            {hoveredIdx !== null && coords[hoveredIdx] && (
              <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3 py-1 font-mono text-[11px] text-[var(--text-primary)]">
                {coords[hoveredIdx].pt.label}: {coords[hoveredIdx].pt[selectedMetric]}
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="h-56 w-full min-w-[460px]"
              role="img"
              aria-label={`${meta.label} trend chart`}
            >
              <defs>
                <linearGradient id={`grad-${selectedMetric}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={meta.stroke} stopOpacity="0.34" />
                  <stop offset="100%" stopColor={meta.stroke} stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padY + chartH * ratio;
                return (
                  <line
                    key={ratio}
                    x1={padX}
                    y1={y}
                    x2={padX + chartW}
                    y2={y}
                    stroke="var(--glass-stroke)"
                    strokeDasharray="3 4"
                  />
                );
              })}

              {areaPath && (
                <motion.path
                  key={`area-${selectedMetric}`}
                  d={areaPath}
                  fill={`url(#grad-${selectedMetric})`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
                />
              )}

              {coords.length > 1 && (
                <motion.polyline
                  key={`line-${selectedMetric}`}
                  fill="none"
                  stroke={meta.stroke}
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={polylinePoints}
                  initial={{ pathLength: 0.25, opacity: 0.35 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
                />
              )}

              {coords.map((c, idx) => (
                <g
                  key={c.pt.bucket}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={hoveredIdx === idx ? 5.5 : 3.5}
                    fill={meta.stroke}
                    stroke="var(--bg-elevated)"
                    strokeWidth="2"
                  />
                  <rect x={c.x - 14} y={padY} width={28} height={chartH} fill="transparent" />
                </g>
              ))}
            </svg>
          </div>

          <div className="flex flex-wrap justify-between gap-2 border-t border-[var(--glass-stroke)] pt-2 font-mono text-[10px] text-[var(--text-muted)]">
            {series
              .filter((_, i) => i === 0 || i === series.length - 1 || i % Math.max(1, Math.floor(series.length / 5)) === 0)
              .map((pt) => (
                <span key={pt.bucket}>{pt.label}</span>
              ))}
          </div>
        </div>
      ) : (
        <div className="mt-6 rounded-2xl border border-dashed border-[var(--glass-stroke)] p-8 text-center text-xs text-[var(--text-secondary)]">
          No telemetry buckets available for the selected range yet.
        </div>
      )}
    </div>
  );
}

export function AdminHorizontalBarList({
  title,
  subtitle,
  items,
  emptyLabel = 'No recorded database entries yet.',
  searchable = false,
  activeOnlyToggle = false,
  defaultActiveOnly = false,
  maxScrollHeightClass,
}: {
  title: string;
  subtitle?: string;
  items: {
    key: string;
    label: string;
    subLabel?: string;
    value: number;
    secondaryText?: string;
  }[];
  emptyLabel?: string;
  searchable?: boolean;
  activeOnlyToggle?: boolean;
  defaultActiveOnly?: boolean;
  maxScrollHeightClass?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [query, setQuery] = useState('');
  const [activeOnly, setActiveOnly] = useState(defaultActiveOnly);

  const normalizedQuery = query.trim().toLowerCase();
  const activeCount = items.filter((i) => i.value > 0).length;
  const visibleItems = items.filter((item) => {
    if (activeOnly && item.value <= 0) return false;
    if (!normalizedQuery) return true;
    return (
      item.label.toLowerCase().includes(normalizedQuery) ||
      (item.subLabel?.toLowerCase().includes(normalizedQuery) ?? false)
    );
  });

  const maxVal = Math.max(1, ...visibleItems.map((i) => i.value));

  return (
    <div className="liquid-card p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">{title}</h2>
          {subtitle && <p className="mt-1 text-xs text-[var(--text-secondary)]">{subtitle}</p>}
        </div>
        {activeOnlyToggle && items.length > 0 && (
          <div className="inline-flex shrink-0 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-0.5 font-mono text-[10px] uppercase tracking-wider">
            <button
              type="button"
              onClick={() => setActiveOnly(true)}
              className={cn(
                'rounded-full px-2.5 py-1 transition-colors',
                activeOnly
                  ? 'bg-[var(--accent)] font-semibold text-[var(--accent-foreground)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveOnly(false)}
              className={cn(
                'rounded-full px-2.5 py-1 transition-colors',
                !activeOnly
                  ? 'bg-[var(--accent)] font-semibold text-[var(--accent-foreground)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              All ({items.length})
            </button>
          </div>
        )}
      </div>

      {searchable && items.length > 6 && (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by branch or college..."
          aria-label={`Filter ${title}`}
          className="liquid-input mt-3 h-9 w-full px-3 text-xs"
        />
      )}

      {visibleItems.length > 0 ? (
        <ul
          className={cn(
            'mt-5 space-y-3.5',
            maxScrollHeightClass && `${maxScrollHeightClass} overflow-y-auto pr-1.5`,
          )}
        >
          {visibleItems.map((item, idx) => {
            const pct = Math.max(item.value > 0 ? 6 : 0, Math.round((item.value / maxVal) * 100));
            return (
              <li key={item.key} className="space-y-1.5">
                <div className="flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="block truncate font-medium text-[var(--text-primary)]">
                      {item.label}
                    </span>
                    {item.subLabel && (
                      <span className="block truncate font-mono text-[10px] text-[var(--text-muted)]">
                        {item.subLabel}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)]">
                    {item.secondaryText ?? item.value}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--glass-surface-subtle)]">
                  <motion.div
                    initial={prefersReduced ? false : { scaleX: 0 }}
                    whileInView={{ scaleX: pct / 100 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{
                      duration: 0.5,
                      delay: prefersReduced ? 0 : Math.min(idx * 0.04, 0.24),
                      ease: EDITORIAL_EASE,
                    }}
                    className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)]"
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-5 rounded-2xl border border-dashed border-[var(--glass-stroke)] p-5 text-center text-xs text-[var(--text-secondary)]">
          {activeOnly && activeCount === 0 && items.length > 0
            ? 'No branches have activity in this range. Switch to All to inspect every configured branch.'
            : emptyLabel}
        </p>
      )}
    </div>
  );
}
