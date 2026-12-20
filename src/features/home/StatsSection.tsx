import React from 'react';
import { BookOpenCheck, Building2, Layers, Users } from 'lucide-react';
import { getPlatformStatistics } from '@/data/platform';
import {
  AnimatedCounter,
  RevealText,
  StaggerContainer,
  StaggerItem,
} from '@/components/ui/MotionPrimitives';

const STAT_ICONS: Record<string, typeof BookOpenCheck> = {
  'stat-approved-resources': BookOpenCheck,
  'stat-verified-students': Users,
  'stat-founding-campus': Building2,
  'stat-resource-categories': Layers,
};

export async function StatsSection() {
  const stats = await getPlatformStatistics();

  return (
    <section className="relative py-20 lg:py-24">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs tracking-[0.2em] uppercase text-[var(--accent)]">
              Platform Telemetry
            </p>
            <RevealText
              as="h2"
              className="mt-2.5 font-serif text-3xl font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl"
            >
              Genuine Platform Metrics
            </RevealText>
          </div>
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] px-4 py-1.5 font-mono text-[11px] tracking-[0.12em] uppercase text-[var(--text-secondary)] shadow-[var(--glass-highlight)] backdrop-blur-xl">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>Live Database Baseline</span>
          </span>
        </div>

        <StaggerContainer className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => {
            const Icon = STAT_ICONS[stat.id] ?? Layers;
            return (
              <StaggerItem key={stat.id}>
                <div className="liquid-card liquid-card-hover group flex h-full flex-col justify-between p-6 sm:p-7">
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--accent-soft)_0%,rgba(139,92,246,0.12)_100%)] text-[var(--accent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] transition-transform duration-200 group-hover:scale-110">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        Live
                      </span>
                    </div>

                    <div className="mt-6 font-serif text-4xl font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl">
                      <AnimatedCounter value={stat.value} suffix={stat.suffix} />
                    </div>
                  </div>

                  <div className="mt-4">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {stat.label}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {stat.detail}
                    </p>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerContainer>
      </div>
    </section>
  );
}
