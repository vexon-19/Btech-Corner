import type { Metadata, Viewport } from 'next';
import { DM_Sans, JetBrains_Mono, Josefin_Sans, Lora } from 'next/font/google';
import './globals.css';
import { SITE_CONFIG } from '@/config/site';
import { THEME_INIT_SCRIPT } from '@/lib/theme-script';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { PwaProvider } from '@/components/pwa/PwaProvider';
import { MotionRoot } from '@/components/layout/MotionRoot';
import { getAvailableBackgroundVideos } from '@/lib/background-assets';
import { AnimatedBackground } from '@/components/layout/AnimatedBackground';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { ShreeGlobalMount } from '@/components/shree/ShreeGlobalMount';

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const lora = Lora({
  subsets: ['latin'],
  variable: '--font-lora',
  display: 'swap',
  style: ['normal', 'italic'],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const josefinSans = Josefin_Sans({
  subsets: ['latin'],
  weight: ['300'],
  variable: '--font-josefin-sans',
  display: 'swap',
});

const resolvedSiteUrl = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://btechcorner.in');
  } catch {
    return new URL('https://btechcorner.in');
  }
})();

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F8FAFC' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1221' },
  ],
};

export const metadata: Metadata = {
  metadataBase: resolvedSiteUrl,
  title: {
    default: `${SITE_CONFIG.brandName} — ${SITE_CONFIG.tagline}`,
    template: `%s · ${SITE_CONFIG.brandName}`,
  },
  description: SITE_CONFIG.description,
  keywords: [
    'BTech Corner',
    'All India Engineering Student Community',
    'Engineering Notes',
    'Previous Year Questions',
    'Student Teams and Projects',
    'RGPV',
    'VTU',
    'AKTU',
    'Hackathons',
  ],
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icons/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'BTech Corner',
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const backgroundVideos = getAvailableBackgroundVideos();

  return (
    <html
      lang="en"
      data-theme="light"
      data-accent="blue"
      data-dark-wave="on"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${dmSans.variable} ${lora.variable} ${jetbrainsMono.variable} ${josefinSans.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen overflow-x-clip bg-transparent font-sans text-[var(--text-primary)] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[120] focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[var(--accent-foreground)]"
        >
          Skip to main content
        </a>

        <ThemeProvider>
          <PwaProvider>
            <MotionRoot>
              <AnimatedBackground videoSources={backgroundVideos} />
              <div className="relative flex min-h-screen flex-col">
                <SiteHeader />
                <main id="main-content" className="flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))] xl:pb-0">
                  {children}
                </main>
                <SiteFooter />
              </div>
              <MobileBottomNav />
              <ShreeGlobalMount />
            </MotionRoot>
          </PwaProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
