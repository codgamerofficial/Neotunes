import type { MetadataRoute } from 'next';

const BASE_URL = 'https://neotunes.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  const routes: Array<{ path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'] }> = [
    { path: '/', priority: 1.0, changeFrequency: 'daily' },
    { path: '/welcome', priority: 0.95, changeFrequency: 'weekly' },
    { path: '/get', priority: 0.95, changeFrequency: 'weekly' },
    { path: '/browse', priority: 0.9, changeFrequency: 'daily' },
    { path: '/search', priority: 0.9, changeFrequency: 'daily' },
    { path: '/lyrics', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/radio', priority: 0.8, changeFrequency: 'daily' },
    { path: '/jam', priority: 0.75, changeFrequency: 'weekly' },
    { path: '/about', priority: 0.7, changeFrequency: 'monthly' },
    { path: '/privacy', priority: 0.5, changeFrequency: 'monthly' },
    { path: '/terms', priority: 0.5, changeFrequency: 'monthly' },
    { path: '/licenses', priority: 0.4, changeFrequency: 'monthly' },
    { path: '/help', priority: 0.6, changeFrequency: 'monthly' },
  ];

  const now = new Date();
  return routes.map((route) => ({
    url: `${BASE_URL}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
