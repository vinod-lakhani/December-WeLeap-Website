import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '../next.config.mjs'
import { ARTICLES } from './articles'
import { FREE_TOOLS } from './tools'

/**
 * Short aliases, checked against the routes they point at.
 *
 * These exist to be PRINTED — on a Reel end card, in a TikTok, read off a
 * screenshot and retyped. That makes them different from an ordinary
 * redirect: the link is in a video that stays up, so the alias has to keep
 * working long after anybody remembers adding it.
 *
 * The failure is quiet. Rename a tool's route — which this site has done
 * twice, /offer to /what-is-my-job-offer-worth and /allocator to
 * /how-should-i-split-my-paycheck — and the alias still returns a tidy 308 to
 * a page that is now a 404. Nothing fails, nothing logs, and the only person
 * who finds out is someone who typed a URL off a screen.
 */
/** The one-word aliases we print. Not the longer legacy ones. */
const SHORT_ALIASES = [
  '/offer',
  '/rent',
  '/paycheck',
  '/loan',
  '/intern',
  '/plan',
  '/age',
  '/card',
  '/fund',
  '/bnpl',
  '/save',
] as const

interface Redirect {
  source: string
  destination: string
  permanent?: boolean
}

/**
 * Loaded in beforeAll rather than at module scope: next.config.mjs exposes
 * redirects() as an async function, and a top-level await here is not allowed
 * under this project's tsconfig module setting.
 */
let bySource = new Map<string, Redirect>()

beforeAll(async () => {
  const list = (await config.redirects?.()) ?? []
  bySource = new Map((list as Redirect[]).map((r) => [r.source, r]))
})

describe('short tool aliases', () => {
  it.each(SHORT_ALIASES)('%s exists', (source) => {
    expect(bySource.get(source), `no redirect for ${source}`).toBeDefined()
  })

  it.each(SHORT_ALIASES)('%s lands on a real tool', (source) => {
    // The whole point: the destination must still be a route FREE_TOOLS
    // serves, not a path that used to be one.
    const dest = bySource.get(source)?.destination
    expect(FREE_TOOLS.map((t) => t.href), `${source} -> ${dest}`).toContain(dest)
  })

  it.each(SHORT_ALIASES)('%s is permanent, because it is published in video', (source) => {
    expect(bySource.get(source)?.permanent).toBe(true)
  })

  it('does not point two aliases at the same tool by accident', () => {
    /**
     * /plan and /allocator both reach the money plan, which is deliberate —
     * one is guessable and one keeps old links alive. This checks the SHORT
     * set only, where a duplicate would mean a tool printed under two names
     * and another printed under none.
     */
    const dests = SHORT_ALIASES.map((s) => bySource.get(s)?.destination)
    expect(new Set(dests).size).toBe(SHORT_ALIASES.length)
  })

  it('covers every tool, so no end card can print an unaliased one', () => {
    /**
     * The set is complete, and completeness is the point rather than a tally.
     * A set with gaps means whoever writes an end card has to check which
     * tools are printable first, and the one time they skip the check is the
     * time a card ships with a 404 on it.
     *
     * This also catches a tool ADDED to FREE_TOOLS without an alias, which is
     * the likelier direction now that the existing ten are covered.
     */
    const covered = new Set(SHORT_ALIASES.map((s) => bySource.get(s)?.destination))
    const without = FREE_TOOLS.filter((t) => !covered.has(t.href)).map((t) => t.href)
    expect(without, `tools with no short alias: ${without.join(', ')}`).toEqual([])
  })

  it('has exactly one alias per tool', () => {
    expect(SHORT_ALIASES).toHaveLength(FREE_TOOLS.length)
  })
})

/**
 * The six /resources articles folded into stronger pages on 18 Dec 2026.
 *
 * A fold has three halves that can drift apart: the redirect, the deleted
 * route, and every link that still points at the old address. A link left
 * behind costs a redirect hop on every click and tells crawlers the old URL
 * is still part of the site.
 */
const FOLDED = {
  '/resources/emergency-fund-guess': '/resources/emergency-fund',
  '/resources/psychology-of-spending': '/resources/income-allocation',
  '/resources/featured-article': '/about',
  '/resources/traditional-tools-fail': '/about',
  '/resources/adaptable-money-system': '/about',
  '/resources/awareness-to-action': '/about',
} as const

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return sourceFiles(full)
    return /\.(ts|tsx)$/.test(name) ? [full] : []
  })
}

describe('folded articles', () => {
  const entries = Object.entries(FOLDED)

  it.each(entries)('%s 308s to %s', (source, destination) => {
    expect(bySource.get(source)?.destination).toBe(destination)
    expect(bySource.get(source)?.permanent).toBe(true)
  })

  it.each(entries)('%s is gone: no route, no card, no sitemap entry', (source) => {
    expect(existsSync(path.join(process.cwd(), 'app', source))).toBe(false)
    expect(ARTICLES.map((a) => a.href)).not.toContain(source)
  })

  it.each(entries)('%s lands on a page that exists', (_source, destination) => {
    expect(existsSync(path.join(process.cwd(), 'app', destination, 'page.tsx'))).toBe(true)
  })

  it('nothing in app/ or components/ still links to a folded address', () => {
    const quoted = new RegExp(`['"\`](${Object.keys(FOLDED).join('|')})['"\`]`)
    const offenders = [...sourceFiles('app'), ...sourceFiles('components')].filter((f) =>
      quoted.test(readFileSync(f, 'utf8')),
    )
    expect(offenders).toEqual([])
  })
})
