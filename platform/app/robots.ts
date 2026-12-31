import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.NEXT_PUBLIC_APP_URL || 'https://arabianconcierge.com').replace(/\/+$/, '')
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api/', '/*?*sandbox=1*', '/*?*trial=*'],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  }
}
