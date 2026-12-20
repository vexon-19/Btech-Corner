import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { ACADEMIC_CATEGORIES } from '@/data/categories';
import { FadeUp, RevealText, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';

export function CategoriesSection() {
  return (
    <section className="relative border-b border-[var(--glass-stroke)] py-20 lg:py-28">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Left Editorial Summary */}
          <div className="lg:col-span-4">
            <FadeUp>
              <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
                Academic Categories
              </span>
              <RevealText
                as="h2"
                className="mt-4 font-serif text-3xl leading-[1.15] font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl"
              >
                Eight structured formats for every engineering semester.
              </RevealText>
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                Every resource uploaded to BTech Corner is tagged by category, college, branch,
                academic year, semester, subject, and unit—turning raw files into searchable
                academic archives.
              </p>

              <div className="liquid-card mt-8 p-6">
                <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--accent)]">
                  Supported Formats
                </p>
                <p className="mt-2 font-mono text-sm font-semibold text-[var(--text-primary)]">
                  PDF · PPT / PPTX · PNG / JPG
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Server-validated uploads with optional cover visuals and duplicate checks.
                </p>
              </div>
            </FadeUp>
          </div>

          {/* Right Frosted Index Ledger */}
          <StaggerContainer className="liquid-card overflow-hidden p-2 sm:p-3 lg:col-span-8">
            <div className="divide-y divide-[var(--glass-stroke)]">
              {ACADEMIC_CATEGORIES.map((category) => (
                <StaggerItem key={category.id}>
                  <Link
                    href={`/resources?category=${category.slug}`}
                    className="group grid grid-cols-1 gap-4 rounded-2xl px-4 py-5 transition-all duration-200 hover:bg-[var(--glass-surface-strong)] sm:grid-cols-12 sm:items-center sm:px-5"
                  >
                    <div className="flex items-baseline gap-4 sm:col-span-5">
                      <span className="font-mono text-xs font-semibold text-[var(--accent)]">
                        {category.index}
                      </span>
                      <h3 className="font-serif text-xl font-medium text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)]">
                        {category.name}
                      </h3>
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--text-secondary)] sm:col-span-5">
                      {category.description}
                    </p>

                    <div className="flex items-center justify-between gap-2 sm:col-span-2 sm:justify-end">
                      <span className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-2.5 py-1 font-mono text-[10px] uppercase text-[var(--text-secondary)]">
                        {category.acceptedFormats[0]}
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 text-[var(--text-muted)] transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)]"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                </StaggerItem>
              ))}
            </div>
          </StaggerContainer>
        </div>
      </div>
    </section>
  );
}
