import type { MetadataRoute } from 'next'

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.NEXT_PUBLIC_APP_URL || 'https://arabianconcierge.com').replace(/\/+$/, '')
  const now = new Date()
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/pricing`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/integrations`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${base}/partners`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${base}/book-demo`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/demo/yacht`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/demo/rental`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/demo/chauffeur`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/demo/stays`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/yacht`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${base}/rental`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${base}/stays`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${base}/chauffeur`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${base}/legal/privacy`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/legal/terms`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/legal/refund`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
  ]
}
