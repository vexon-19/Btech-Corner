import React from 'react';
import { Quote } from 'lucide-react';
import { getRealTestimonials } from '@/data/platform';
import { FadeUp, RevealText } from '@/components/ui/MotionPrimitives';

export function TestimonialsSection() {
  const testimonials = getRealTestimonials();

  // Strictly only render testimonials when genuine verified student reviews exist.
  if (testimonials.length === 0) {
    return null;
  }

  return (
    <section className="relative border-b border-[var(--glass-stroke)] py-20 lg:py-28">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 lg:px-12">
        <FadeUp>
          <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.16em] uppercase text-[var(--accent)]">
            Student Voices
          </span>
          <RevealText
            as="h2"
            className="mt-3 font-serif text-3xl font-medium tracking-tight text-[var(--text-primary)] sm:text-4xl"
          >
            Verified experiences from engineering students.
          </RevealText>
        </FadeUp>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {testimonials.map((item) => (
            <blockquote
              key={item.id}
              className="liquid-card liquid-card-hover flex flex-col justify-between p-7"
            >
              <div>
                <Quote className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
                <p className="mt-4 font-serif text-lg leading-relaxed text-[var(--text-primary)]">
                  “{item.quote}”
                </p>
              </div>
              <footer className="mt-6 border-t border-[var(--glass-stroke)] pt-4">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {item.authorName}
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {item.branch} · {item.college}
                </p>
              </footer>
            </blockquote>
          ))}
        </div>
      </div>
    </section>
  );
}
