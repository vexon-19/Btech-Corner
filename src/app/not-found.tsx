import { ArrowLeft } from 'lucide-react';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';

export default function NotFound() {
  return (
    <section className="relative flex min-h-[70vh] items-center justify-center overflow-hidden border-b border-[var(--glass-stroke)] px-5 py-20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/3 h-80 w-80 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
      </div>
      <div className="liquid-card relative max-w-lg p-10 text-center">
        <span className="inline-flex rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-[11px] font-medium tracking-[0.18em] uppercase text-[var(--accent)]">
          Error 404
        </span>
        <h1 className="mt-4 font-serif text-4xl font-medium text-[var(--text-primary)]">
          Page not found
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          The academic path you requested could not be located. Return to the BTech Corner
          homepage to continue exploring.
        </p>
        <div className="mt-8">
          <LiquidLinkButton href="/" variant="pill" size="md">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Return Home</span>
          </LiquidLinkButton>
        </div>
      </div>
    </section>
  );
}
