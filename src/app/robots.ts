import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://btechcorner.in').replace(/\/+$/, '');
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/admin',
          '/admin/',
          '/api/',
          '/dashboard',
          '/dashboard/',
          '/moderator',
          '/notifications',
          '/onboarding',
          '/profile',
          '/resources',
          '/resources/',
          '/study-hub',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
