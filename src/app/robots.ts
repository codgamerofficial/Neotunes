import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/welcome', '/browse', '/search', '/lyrics', '/about', '/privacy', '/terms', '/licenses', '/help'],
        disallow: ['/api/', '/debug/', '/delete-account'],
      },
    ],
    sitemap: 'https://neotunes.vercel.app/sitemap.xml',
  };
}
