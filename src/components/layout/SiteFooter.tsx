import React from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { AUTH_NAV_ITEMS, PRIMARY_NAV_ITEMS, SITE_CONFIG } from '@/config/site';
import { ACADEMIC_CATEGORIES } from '@/data/categories';
import { NavbarLogoMark } from '@/components/brand/NavbarLogoMark';
import { AdminPortalButton } from '@/components/layout/AdminPortalButton';
import { ReportBugButton } from '@/components/support/ReportBugButton';
import { InstallAppButton } from '@/components/pwa/InstallAppButton';

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="relative border-t border-[var(--glass-stroke)] bg-[var(--glass-nav-bg)] backdrop-blur-[var(--glass-blur-nav)]">
      <div className="mx-auto max-w-[1380px] px-4 pt-8 pb-[max(2rem,calc(env(safe-area-inset-bottom)+1rem))] sm:px-8 sm:pt-14 sm:pb-12 lg:px-12">
        {/* Mobile Simplified Expandable Footer */}
        <div className="space-y-4 pb-6 md:hidden">
          <div className="space-y-2.5">
            <NavbarLogoMark />
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {SITE_CONFIG.institution.shortName} · Founded by {SITE_CONFIG.founder.name}
            </p>
          </div>

          <div className="divide-y divide-[var(--glass-stroke)] overflow-hidden rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)]">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-semibold text-[var(--text-primary)]">
                <span>Explore</span>
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <ul className="grid grid-cols-2 gap-2 px-4 pb-3.5 text-xs text-[var(--text-secondary)]">
                <li><Link href="/resources" className="hover:text-[var(--accent)]">Study Hub</Link></li>
                <li><Link href="/teams" className="hover:text-[var(--accent)]">Teams &amp; Projects</Link></li>
                <li><Link href="/community" className="hover:text-[var(--accent)]">Community</Link></li>
                <li><Link href="/events" className="hover:text-[var(--accent)]">Events</Link></li>
                <li><Link href="/opportunities" className="hover:text-[var(--accent)]">Opportunities</Link></li>
                <li><Link href="/ai-assistant" className="hover:text-[var(--accent)]">SHREE AI</Link></li>
              </ul>
            </details>

            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-semibold text-[var(--text-primary)]">
                <span>Account &amp; Support</span>
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <ul className="grid grid-cols-2 gap-2 px-4 pb-3.5 text-xs text-[var(--text-secondary)]">
                {AUTH_NAV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="hover:text-[var(--accent)]">{item.label}</Link>
                  </li>
                ))}
                <li><Link href="/report-bug" className="hover:text-[var(--accent)]">Report a Bug</Link></li>
                <li><Link href="/contact" className="hover:text-[var(--accent)]">Contact</Link></li>
              </ul>
            </details>

            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-semibold text-[var(--text-primary)]">
                <span>About</span>
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <ul className="grid grid-cols-2 gap-2 px-4 pb-3.5 text-xs text-[var(--text-secondary)]">
                <li><Link href="/about" className="hover:text-[var(--accent)]">About Platform</Link></li>
                <li><Link href="/founder" className="hover:text-[var(--accent)]">Founder Story</Link></li>
                <li><Link href="/contributors" className="hover:text-[var(--accent)]">Contributors</Link></li>
              </ul>
            </details>
          </div>
        </div>

        {/* Desktop Multi-Column Footer (unchanged) */}
        <div className="hidden grid-cols-1 gap-10 pb-12 md:grid md:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-4">
            <NavbarLogoMark />
            <p className="max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">
              {SITE_CONFIG.description}
            </p>
            <div className="rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-4 shadow-[var(--glass-highlight)]">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                {SITE_CONFIG.institution.name}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Founded by {SITE_CONFIG.founder.name} · {SITE_CONFIG.founder.course}
              </p>
            </div>
          </div>

          <div className="lg:col-span-2">
            <p className="mb-4 font-mono text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--text-muted)]">
              Navigation
            </p>
            <ul className="space-y-2.5 text-sm">
              {PRIMARY_NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <p className="mb-4 font-mono text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--text-muted)]">
              Academic Formats
            </p>
            <ul className="grid grid-cols-1 gap-2.5 text-sm">
              {ACADEMIC_CATEGORIES.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <Link
                    href={`/resources?category=${cat.slug}`}
                    className="text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <p className="mb-4 font-mono text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--text-muted)]">
              Platform Access
            </p>
            <ul className="space-y-2.5 text-sm">
              {AUTH_NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/ai-assistant"
                  className="text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]"
                >
                  AI Study Assistant
                </Link>
              </li>
              <li>
                <Link
                  href="/founder"
                  className="text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]"
                >
                  Founder Story
                </Link>
              </li>
              <li>
                <Link
                  href="/report-bug"
                  className="text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]"
                >
                  Report a Bug
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="flex flex-col items-start justify-between gap-3 border-t border-[var(--border-default)] pt-5 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:gap-4 sm:pt-7">
          <p>
            © {year} {SITE_CONFIG.brandName}. Initiated at {SITE_CONFIG.institution.shortName}.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <p className="hidden font-mono tracking-[0.14em] uppercase text-[var(--accent)] md:block">
              {SITE_CONFIG.tagline} · Built with integrity
            </p>
            <InstallAppButton variant="footer" />
            <ReportBugButton />
            <AdminPortalButton variant="footer" />
          </div>
        </div>
      </div>
    </footer>
  );
}
