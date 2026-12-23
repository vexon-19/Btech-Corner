import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Download, Eye, FileCheck2, Lock, Search, ShieldAlert, Upload } from 'lucide-react';
import { getApprovedResources } from '@/data/platform';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { StudyHubAuthGate } from '@/features/resources/StudyHubAuthGate';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';
import { PopIn, RevealText, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';

export async function LatestResourcesSection() {
  const ctx = await getAuthenticatedContext();
  const resources = ctx ? await getApprovedResources(ctx, 3) : [];

  return (
    <section className="relative py-20 lg:py-24">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <div className="mb-12 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs tracking-[0.2em] uppercase text-[var(--accent)]">
              Approved Repository
            </p>
            <RevealText
              as="h2"
              className="mt-2.5 font-serif text-3xl font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl"
            >
              Latest Approved Resources
            </RevealText>
          </div>

          <LiquidLinkButton href="/resources?scope=all" variant="secondary" size="md" className="group rounded-full">
            <span>View More</span>
            <ArrowUpRight
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </LiquidLinkButton>
        </div>

        {ctx && (
          <form
            action="/resources"
            method="get"
            className="mb-8 flex flex-col gap-3 sm:flex-row"
            role="search"
            aria-label="Search all study resources"
          >
            <input type="hidden" name="scope" value="all" />
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                name="q"
                placeholder="Search all resources by title, subject, branch, semester, university, or type..."
                aria-label="Search all Study Hub resources"
                className="liquid-input h-11 w-full pr-4 pl-11 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,var(--accent)_0%,var(--accent-secondary)_100%)] px-6 text-xs font-semibold tracking-wider uppercase text-[var(--accent-foreground)] shadow-[0_8px_20px_-6px_var(--accent-glow)] transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.965]"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Search All</span>
            </button>
          </form>
        )}

        {!ctx ? (
          <StudyHubAuthGate compact nextPath="/resources" />
        ) : resources.length > 0 ? (
          <div className="space-y-8">
            <StaggerContainer className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {resources.map((item) => (
                <StaggerItem key={item.id}>
                  <article className="liquid-card liquid-card-hover group flex h-full flex-col justify-between p-6">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-semibold tracking-wider uppercase text-[var(--accent)]">
                          {item.category}
                        </span>
                        <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)]">
                          Sem {item.semester} · {item.subject}
                        </span>
                      </div>

                      <Link
                        href={`/resources/${item.id}`}
                        className="mt-4 block font-serif text-xl font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--accent)]"
                      >
                        {item.title}
                      </Link>
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-6 space-y-4 border-t border-[var(--border-default)] pt-4">
                      <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        {item.uploaderId ? (
                          <Link
                            href={`/contributors/${item.uploaderId}`}
                            className="font-medium text-[var(--text-primary)] hover:text-[var(--accent)] hover:underline"
                          >
                            {item.contributorName}
                          </Link>
                        ) : (
                          <span className="font-medium text-[var(--text-primary)]">
                            {item.contributorName}
                          </span>
                        )}
                        <span className="font-mono text-[11px]">
                          {item.downloadCount} downloads
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <LiquidLinkButton
                          href={`/resources/${item.id}`}
                          variant="secondary"
                          size="sm"
                          className="flex-1 rounded-full"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View</span>
                        </LiquidLinkButton>
                        {item.allowDownload !== false ? (
                          <a
                            href={`/api/resources/${encodeURIComponent(item.id)}/file?mode=download`}
                            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-white/25 bg-[linear-gradient(135deg,var(--accent)_0%,var(--accent-secondary)_100%)] px-3.5 text-xs font-semibold text-[var(--accent-foreground)] shadow-[inset_0_1px_1px_rgba(255,255,255,0.42),0_10px_24px_-8px_var(--accent-border)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.58),0_14px_28px_-8px_var(--accent-glow)] active:scale-[0.965]"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Download</span>
                          </a>
                        ) : (
                          <span className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 font-mono text-[11px] font-medium uppercase text-[var(--text-secondary)]">
                            <Lock className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                            <span>Preview Only</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                </StaggerItem>
              ))}
            </StaggerContainer>

            <div className="flex flex-col items-center gap-2 pt-2 text-center">
              <p className="font-mono text-[11px] tracking-wider uppercase text-[var(--text-muted)]">
                Showing the 3 newest uploaded resources
              </p>
              <LiquidLinkButton
                href="/resources?scope=all"
                variant="primary"
                size="md"
                className="group rounded-full px-7"
              >
                <span>View More Resources</span>
                <ArrowUpRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </LiquidLinkButton>
            </div>
          </div>
        ) : (
          <PopIn className="liquid-card group grid grid-cols-1 overflow-hidden lg:grid-cols-12">
            <div className="p-8 sm:p-10 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1.5 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[var(--accent)]">
                <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Live Moderation Gate · 0 Synthetic Entries</span>
              </div>
              <h3 className="mt-5 font-serif text-2xl font-medium text-[var(--text-primary)] sm:text-3xl">
                Be the first wave of verified academic contributors.
              </h3>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
                BTech Corner never populates its library with fabricated PDFs or artificial download
                counts. Only real student submissions that pass moderation review appear publicly.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <LiquidLinkButton href="/dashboard/upload" variant="primary" size="md" className="rounded-full">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Join to Contribute</span>
                </LiquidLinkButton>
                <LiquidLinkButton href="/resources" variant="secondary" size="md" className="rounded-full">
                  <span>Explore Filters</span>
                </LiquidLinkButton>
              </div>
            </div>

            <div className="flex flex-col justify-between border-t border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-8 lg:col-span-5 lg:border-t-0 lg:border-l">
              <div>
                <p className="font-mono text-[11px] font-semibold tracking-[0.16em] uppercase text-[var(--text-secondary)]">
                  Publication Integrity Rules
                </p>
                <ul className="mt-4 space-y-3.5 text-sm text-[var(--text-primary)]">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>Uploader identity binds automatically to the authenticated account.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>Every submission enters Pending Review before public listing.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>Downloads & helpful votes track strictly genuine student activity.</span>
                  </li>
                </ul>
              </div>
              <div className="mt-6 flex items-center gap-2 border-t border-[var(--border-default)] pt-4 text-xs text-[var(--text-secondary)]">
                <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span>Private storage & RLS enforced on every upload.</span>
              </div>
            </div>
          </PopIn>
        )}
      </div>
    </section>
  );
}
