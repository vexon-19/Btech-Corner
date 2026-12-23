import type { Metadata } from 'next';
import { ArrowLeft, Mail, MapPin, ShieldCheck } from 'lucide-react';
import { getFounderSocialLinks, getPlatformContactEmail, SITE_CONFIG } from '@/config/site';
import { FadeUp, RevealText } from '@/components/ui/MotionPrimitives';
import { LiquidLinkButton } from '@/components/ui/LiquidButton';

export const metadata: Metadata = {
  title: 'Contact',
  description: 'Get in touch with BTech Corner at IPS Academy, Indore.',
};

export default function ContactPage() {
  const contactEmail = getPlatformContactEmail();
  const socialLinks = getFounderSocialLinks().filter((item) => Boolean(item.url));

  return (
    <section className="relative min-h-[75vh] overflow-hidden border-b border-[var(--glass-stroke)] py-8 sm:py-20 lg:py-28">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/4 h-80 w-80 rounded-full bg-[var(--ambient-sky)] blur-3xl opacity-80" />
        <div className="absolute -bottom-24 right-1/4 h-80 w-80 rounded-full bg-[var(--ambient-violet)] blur-3xl opacity-75" />
      </div>

      <div className="relative mx-auto max-w-[1140px] px-4 sm:px-8">
        <FadeUp className="mb-5 border-b border-[var(--glass-stroke)] pb-4 sm:mb-8 sm:pb-5">
          <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-medium tracking-[0.1em] uppercase text-[var(--accent)] sm:px-3.5 sm:text-[11px] sm:tracking-[0.16em]">
            Contact &amp; Campus Support
          </span>
        </FadeUp>

        <RevealText
          as="h1"
          className="font-serif text-[26px] leading-[1.18] font-medium tracking-tight text-[var(--text-primary)] sm:text-5xl sm:leading-[1.12]"
        >
          Connect with the BTech Corner initiative.
        </RevealText>

        <div className="mt-6 grid grid-cols-1 gap-5 sm:mt-10 sm:gap-6 lg:grid-cols-12">
          <FadeUp className="liquid-card space-y-5 p-5 sm:space-y-6 sm:p-8 lg:col-span-7">
            <div className="flex items-start gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Founding Institution
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {SITE_CONFIG.institution.name}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 border-t border-[var(--glass-stroke)] pt-6">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                <Mail className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Platform Contact Channel
                </h2>
                {contactEmail ? (
                  <a
                    href={`mailto:${contactEmail}`}
                    className="mt-1 inline-block text-sm font-medium text-[var(--accent)] underline underline-offset-4"
                  >
                    {contactEmail}
                  </a>
                ) : (
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Configure{' '}
                    <code className="rounded-md border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-1.5 py-0.5 font-mono text-xs">
                      NEXT_PUBLIC_CONTACT_EMAIL
                    </code>{' '}
                    in environment variables to publish your official contact email.
                  </p>
                )}
              </div>
            </div>

            {socialLinks.length > 0 && (
              <div className="border-t border-[var(--glass-stroke)] pt-6">
                <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                  Configured Founder Channels
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {socialLinks.map((item) => (
                    <a
                      key={item.id}
                      href={item.url!}
                      target={item.id === 'email' ? undefined : '_blank'}
                      rel={item.id === 'email' ? undefined : 'noopener noreferrer'}
                      className="rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-all hover:border-[var(--accent)] hover:bg-[var(--glass-surface-strong)] hover:text-[var(--accent)]"
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </FadeUp>

          <FadeUp delay={0.12} className="liquid-card flex flex-col justify-between p-8 lg:col-span-5">
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-serif text-2xl font-medium text-[var(--text-primary)]">
                Direct Inquiry & Feedback Form
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                To keep every user interaction genuine, the database-backed support inquiry and
                academic report workflow activates alongside Supabase backend integration instead of
                simulating fake form submissions.
              </p>
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <LiquidLinkButton href="/founder" variant="secondary" size="sm" className="rounded-full">
                Founder Page
              </LiquidLinkButton>
              <LiquidLinkButton href="/" variant="pill" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Home</span>
              </LiquidLinkButton>
            </div>
          </FadeUp>
        </div>
      </div>
    </section>
  );
}
