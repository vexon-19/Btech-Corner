import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://btechcorner.in').replace(/\/+$/, '');
  const now = new Date();
  const routes = [
    { path: '', priority: 1, changeFrequency: 'daily' as const },
    { path: '/teams', priority: 0.9, changeFrequency: 'daily' as const },
    { path: '/community', priority: 0.9, changeFrequency: 'daily' as const },
    { path: '/colleges', priority: 0.8, changeFrequency: 'weekly' as const },
    { path: '/events', priority: 0.8, changeFrequency: 'daily' as const },
    { path: '/opportunities', priority: 0.8, changeFrequency: 'daily' as const },
    { path: '/contributors', priority: 0.7, changeFrequency: 'weekly' as const },
    { path: '/ai-assistant', priority: 0.7, changeFrequency: 'weekly' as const },
    { path: '/about', priority: 0.5, changeFrequency: 'monthly' as const },
    { path: '/founder', priority: 0.5, changeFrequency: 'monthly' as const },
    { path: '/contact', priority: 0.5, changeFrequency: 'monthly' as const },
    { path: '/register', priority: 0.6, changeFrequency: 'monthly' as const },
  ];

  return routes.map((r) => ({
    url: `${siteUrl}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}
