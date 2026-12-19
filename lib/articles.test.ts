import { describe, expect, it } from 'vitest'

import { ARTICLES, FEATURED_ARTICLE } from './articles'
import { articleSchema } from './structured-data'

describe('ARTICLES', () => {
  it('has exactly one featured article, which /resources puts at the top', () => {
    // FEATURED_ARTICLE is a non-null assertion: with none, /resources throws.
    expect(ARTICLES.filter((a) => a.featured)).toHaveLength(1)
    expect(FEATURED_ARTICLE).toBeDefined()
  })

  it('never has a last-updated date before the publish date', () => {
    const backwards = ARTICLES.filter(
      (a) => a.dateModified && a.datePublished && a.dateModified < a.datePublished,
    ).map((a) => a.href)
    expect(backwards).toEqual([])
  })

  it('sends dateModified in the schema only for a revised article', () => {
    for (const a of ARTICLES) {
      expect(articleSchema(a).dateModified).toBe(a.dateModified)
    }
  })
})
