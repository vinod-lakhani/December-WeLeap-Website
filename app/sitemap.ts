import type { MetadataRoute } from 'next'
import { FREE_TOOLS } from '@/lib/tools'
import { ARTICLES } from '@/lib/articles'
import { METHODOLOGY_UPDATED } from '@/lib/methodology'

/**
 * The site had no sitemap at all, so every page — including the free
 * tools that are the top of the funnel — relied on being crawled by luck.
 *
 * Tools are pulled from FREE_TOOLS so a new one is listed the moment it is
 * registered, rather than depending on someone remembering this file. That is
 * also how the money plan tool gets listed — it is a registered tool now, not
 * a special case, and its URL moved once already without this file changing.
 *
 * Deliberately excluded:
 *  - /join, /early-access, /sms-notifications — campaign and flow-entry
 *    pages, not destinations we want ranked.
 */

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.weleap.ai'

const CORE: {
  path: string
  priority: number
  freq: MetadataRoute.Sitemap[number]['changeFrequency']
  /** Last visible change, from the commit history of the page and the components only it uses. */
  updated: string
}[] = [
  { path: '/', priority: 1.0, freq: 'weekly', updated: '2026-11-29' },
  { path: '/tools', priority: 0.9, freq: 'weekly', updated: '2026-12-18' },
  { path: '/pricing', priority: 0.7, freq: 'monthly', updated: '2026-12-04' },
  { path: '/about', priority: 0.5, freq: 'monthly', updated: '2026-12-18' },
  { path: '/methodology', priority: 0.5, freq: 'monthly', updated: METHODOLOGY_UPDATED },
  { path: '/resources', priority: 0.6, freq: 'weekly', updated: '2026-12-18' },
  // Higher than the legal pages: this is the App Store support URL and the
  // page people reach by searching "weleap support", so it has to be findable.
  { path: '/support', priority: 0.6, freq: 'monthly', updated: '2026-09-22' },
  { path: '/privacy-policy', priority: 0.3, freq: 'yearly', updated: '2026-12-05' },
  { path: '/terms-of-service', priority: 0.3, freq: 'yearly', updated: '2026-09-04' },
]

/**
 * Articles come from lib/articles.ts rather than a list maintained here.
 *
 * This file used to carry its own copy of the twelve routes, which is the same
 * duplication that had already let the /resources cards drift out of step with
 * the articles' own bylines. One registry, one place to add an article.
 */

/**
 * Every URL carries a real `lastModified`.
 *
 * It used to be `new Date()` at build time, so every URL shared one timestamp
 * that changed on each deploy whether or not the page had. That is the pattern
 * Google discounts lastmod for, so the field was dropped everywhere except the
 * articles. Now each core page and tool stores the date it last changed
 * (CORE above, `updated` in FREE_TOOLS), and the articles keep their printed
 * publication date. Bump the date in the same PR that changes the page.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...CORE.map((c) => ({
      // The homepage canonical resolves to the bare origin with no trailing
      // slash, so the sitemap has to say the same thing — otherwise the two
      // nominally describe different URLs.
      url: c.path === '/' ? SITE : `${SITE}${c.path}`,
      lastModified: c.updated,
      changeFrequency: c.freq,
      priority: c.priority,
    })),
    // The tools are the acquisition surface, so they rank just under the
    // homepage and above everything else.
    ...FREE_TOOLS.map((t) => ({
      url: `${SITE}${t.href}`,
      lastModified: t.updated,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    ...ARTICLES.map((a) => ({
      url: `${SITE}${a.href}`,
      // The last rewrite if there was one, so a refreshed article reads as
      // changed to IndexNow and Google; otherwise the publish date.
      ...((a.dateModified ?? a.datePublished) ? { lastModified: a.dateModified ?? a.datePublished! } : {}),
      changeFrequency: 'monthly' as const,
      priority: 0.4,
    })),
  ]
}
