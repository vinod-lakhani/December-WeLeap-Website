/**
 * Tells IndexNow (Bing, Yandex, Seznam, Naver) which URLs changed, after each
 * production deploy. Run by .github/workflows/indexnow.yml.
 *
 * Only changed URLs are sent: a URL whose sitemap lastmod moved, that is new,
 * or that has left the sitemap since the last deploy. The last kind is a page
 * that was removed or now redirects (the six folded /resources articles, 18
 * Dec 2026); IndexNow asks for deleted URLs too, so engines recrawl and drop
 * them instead of waiting to notice. Re-submitting every URL on every deploy is what IndexNow asks sites not
 * to do. The previous deploy's sitemap is the baseline; the workflow keeps it
 * in the Actions cache. With no baseline (first run, or the cache expired after
 * 7 idle days), every URL is sent once.
 *
 * The key is public by design: IndexNow proves ownership by fetching it from
 * keyLocation on the same host.
 *
 * Usage: node scripts/indexnow.mjs <current-sitemap.xml> [previous-sitemap.xml]
 * Set INDEXNOW_DRY_RUN=1 to print the URLs without sending them.
 */
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const HOST = 'www.weleap.ai'
export const KEY = '6aafd246f7f685b5f0fa5850913330e6'
export const KEY_LOCATION = `https://${HOST}/${KEY}.txt`

/** url -> lastmod ('' when the entry has none). */
export function parseSitemap(xml) {
  const entries = new Map()
  for (const block of xml.match(/<url>[\s\S]*?<\/url>/g) ?? []) {
    const loc = block.match(/<loc>\s*([^<]+?)\s*<\/loc>/)?.[1]
    if (!loc) continue
    entries.set(loc, block.match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/)?.[1] ?? '')
  }
  return entries
}

/**
 * URLs that are new in `next`, whose lastmod differs from `prev`, or that were
 * in `prev` and are gone from `next`. With no `prev`, everything in `next`.
 */
export function changedUrls(next, prev) {
  if (!prev || prev.size === 0) return [...next.keys()]
  const changed = [...next].filter(([url, lastmod]) => prev.get(url) !== lastmod).map(([url]) => url)
  const removed = [...prev.keys()].filter((url) => !next.has(url))
  return [...changed, ...removed]
}

async function main() {
  const [currentPath, previousPath] = process.argv.slice(2)
  const next = parseSitemap(readFileSync(currentPath, 'utf8'))
  if (next.size === 0) throw new Error(`no <url> entries in ${currentPath}`)
  const prev = previousPath && existsSync(previousPath) ? parseSitemap(readFileSync(previousPath, 'utf8')) : null
  const urlList = changedUrls(next, prev).filter((u) => new URL(u).hostname === HOST)

  console.log(`${urlList.length} URLs changed, added or removed (${next.size} in the sitemap)${prev ? '' : ' (no baseline, sending all)'}`)
  urlList.forEach((u) => console.log(`  ${u}`))
  if (urlList.length === 0 || process.env.INDEXNOW_DRY_RUN) return

  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList }),
  })
  console.log(`IndexNow responded ${res.status}`)
  // 200 and 202 are both success (202: key not yet verified, accepted).
  if (res.status !== 200 && res.status !== 202) process.exit(1)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
