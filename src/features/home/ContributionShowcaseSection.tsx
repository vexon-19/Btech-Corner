import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Award, BadgeCheck } from 'lucide-react';
import { CONTRIBUTOR_BADGES } from '@/data/categories';
import { getFeaturedContributors } from '@/data/platform';
import { FadeUp, RevealText, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';

export async function ContributionShowcaseSection() {
  const contributors = await getFeaturedContributors();

  return (
    <section className="relative border-b border-[var(--glass-stroke)] py-20 lg:py-28">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Left Contributor Ledger / Day-1 Launch Panel */}
          <div className="lg:col-span-5">
            <FadeUp>
              <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
                Student Contribution Showcase
              </span>
              <RevealText
                as="h2"
                className="mt-4 font-serif text-3xl leading-[1.15] font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl"
              >
                Real attribution for students who lift their branch.
              </RevealText>
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                Every approved resource carries immutable credit back to its authentic uploader.
                Helpful votes and milestone badges turn consistent sharing into a verifiable
                campus record.
              </p>
            </FadeUp>

            <FadeUp delay={0.12} className="liquid-card mt-8 p-6 sm:p-7">
              {contributors.length > 0 ? (
                <div className="space-y-4">
                  <ul className="divide-y divide-[var(--glass-stroke)]">
                    {contributors.map((person) => (
                      <li key={person.id} className="flex items-center justify-between gap-3 py-3.5">
                        <Link
                          href={`/contributors/${person.id}`}
                          className="min-w-0 flex-1 transition-colors hover:text-[var(--accent)]"
                        >
                          <p className="truncate text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]">
                            {person.name}
                          </p>
                          <p className="truncate text-xs text-[var(--text-secondary)]">
                            {person.branch} · {person.college}
                          </p>
                        </Link>
                        <span className="shrink-0 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 font-mono text-[11px] text-[var(--accent)]">
                          {person.approvedResourceCount} approved
                        </span>
                      </li>
                    ))}
                  </ul>
                  <LiquidLinkButton
                    href="/contributors"
                    variant="secondary"
                    size="sm"
                    className="rounded-full"
                  >
                    <span>View Full Leaderboard</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </LiquidLinkButton>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 font-mono text-[11px] tracking-[0.14em] uppercase text-[var(--accent)]">
                    <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                    <span>Verified Leaderboard Ready</span>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    Public contributor profiles activate once real student accounts verify their
                    email and have their first resource approved. Zero placeholder students are
                    ever listed.
                  </p>
                  <LiquidLinkButton
                    href="/contributors"
                    variant="secondary"
                    size="sm"
                    className="rounded-full"
                  >
                    <span>Explore Contributor System</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </LiquidLinkButton>
                </div>
              )}
            </FadeUp>
          </div>

          {/* Right Badge Architecture Grid */}
          <StaggerContainer className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
            {CONTRIBUTOR_BADGES.map((badge, index) => (
              <StaggerItem
                key={badge.id}
                className="liquid-card liquid-card-hover flex flex-col justify-between p-6 sm:p-7"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-1 font-mono text-[10px] tracking-[0.14em] text-[var(--text-muted)]">
                      BADGE 0{index + 1}
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Award className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </div>
                  <h3 className="mt-5 font-serif text-2xl font-medium text-[var(--text-primary)]">
                    {badge.name}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {badge.description}
                  </p>
                </div>
                <div className="mt-6 border-t border-[var(--glass-stroke)] pt-4">
                  <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--accent)]">
                    Earned By · {badge.criterion}
                  </span>
                </div>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </div>
      </div>
    </section>
  );
}
