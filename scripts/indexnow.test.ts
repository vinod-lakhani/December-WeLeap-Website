import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { changedUrls, KEY, parseSitemap } from './indexnow.mjs'

const xml = (entries: [string, string?][]) =>
  `<urlset>${entries
    .map(([loc, lastmod]) => `<url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`)
    .join('')}</urlset>`

describe('IndexNow', () => {
  it('serves the key file the submission points at', () => {
    const file = join(process.cwd(), 'public', `${KEY}.txt`)
    expect(existsSync(file)).toBe(true)
    expect(readFileSync(file, 'utf8').trim()).toBe(KEY)
  })

  it('sends only new URLs and URLs whose lastmod moved', () => {
    const prev = parseSitemap(xml([['https://www.weleap.ai/a', '2026-12-01'], ['https://www.weleap.ai/b', '2026-12-01']]))
    const next = parseSitemap(
      xml([
        ['https://www.weleap.ai/a', '2026-12-01'],
        ['https://www.weleap.ai/b', '2026-12-05'],
        ['https://www.weleap.ai/c', '2026-12-05'],
      ]),
    )
    expect(changedUrls(next, prev)).toEqual(['https://www.weleap.ai/b', 'https://www.weleap.ai/c'])
  })

  it('sends URLs that left the sitemap, such as a page that now redirects', () => {
    const prev = parseSitemap(xml([['https://www.weleap.ai/a', '2026-12-01'], ['https://www.weleap.ai/gone', '2026-03-21']]))
    const next = parseSitemap(xml([['https://www.weleap.ai/a', '2026-12-01']]))
    expect(changedUrls(next, prev)).toEqual(['https://www.weleap.ai/gone'])
  })

  it('sends everything when there is no previous sitemap', () => {
    const next = parseSitemap(xml([['https://www.weleap.ai/a', '2026-12-01'], ['https://www.weleap.ai']]))
    expect(changedUrls(next, null)).toEqual(['https://www.weleap.ai/a', 'https://www.weleap.ai'])
  })
})
