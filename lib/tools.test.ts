import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { FREE_TOOLS } from './tools'
import { methodBySlug } from './methodology'
import { toolSchema } from './structured-data'

/**
 * The registry drives the /tools grid, the footer, the sitemap and the
 * homepage, so a mistake here is visible on every surface at once.
 *
 * Icons in particular went wrong quietly. There were seven assets for nine
 * tools, and the two repeats landed side by side in the first row of the grid
 * — two identical rockets on Money Plan and First Paycheck Setup — which is
 * the kind of thing that survives review because nobody diffs a screenshot.
 */
describe('FREE_TOOLS', () => {
  it('gives every tool its own icon', () => {
    const byIcon = new Map<string, string[]>()
    FREE_TOOLS.forEach((t) => byIcon.set(t.icon, [...(byIcon.get(t.icon) ?? []), t.name]))

    const shared = [...byIcon.entries()].filter(([, tools]) => tools.length > 1)
    expect(shared.map(([icon, tools]) => `${icon} -> ${tools.join(', ')}`)).toEqual([])
  })

  it('points every icon at a file that exists', () => {
    const missing = FREE_TOOLS.filter(
      (t) => !existsSync(path.join(process.cwd(), 'public', t.icon)),
    ).map((t) => `${t.name}: ${t.icon}`)

    expect(missing).toEqual([])
  })

  it('keeps slugs and hrefs unique', () => {
    expect(new Set(FREE_TOOLS.map((t) => t.slug)).size).toBe(FREE_TOOLS.length)
    expect(new Set(FREE_TOOLS.map((t) => t.href)).size).toBe(FREE_TOOLS.length)
  })

  // `updated` is the sitemap's lastmod, so a malformed or future date would
  // put a false freshness claim on the page Google trusts least to have one.
  it('gives every tool a real last-updated date', () => {
    const bad = FREE_TOOLS.filter(
      (t) => !/^\d{4}-\d{2}-\d{2}$/.test(t.updated) || Number.isNaN(Date.parse(t.updated)) || Date.parse(t.updated) > Date.now(),
    ).map((t) => `${t.name}: ${t.updated}`)

    expect(bad).toEqual([])
  })

  it('gives every tool a first-published date no later than its last update', () => {
    const bad = FREE_TOOLS.filter(
      (t) => !/^\d{4}-\d{2}-\d{2}$/.test(t.published) || Number.isNaN(Date.parse(t.published)) || t.published > t.updated,
    ).map((t) => `${t.name}: ${t.published} / ${t.updated}`)

    expect(bad).toEqual([])
  })

  it('gives every tool a methodology section with assumptions', () => {
    const missing = FREE_TOOLS.filter((t) => !methodBySlug(t.slug)?.assumptions.length).map((t) => t.slug)

    expect(missing).toEqual([])
  })

  it('puts the byline facts in the WebApplication markup', () => {
    for (const t of FREE_TOOLS) {
      const s = toolSchema(t)
      expect(s.author).toMatchObject({ '@type': 'Person', name: 'Vinod Lakhani' })
      expect(s.author.url).toMatch(/\/about$/)
      expect(s.datePublished).toBe(t.published)
      expect(s.dateModified).toBe(t.updated)
    }
  })
})
