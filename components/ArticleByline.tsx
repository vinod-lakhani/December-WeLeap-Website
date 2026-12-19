import Link from 'next/link'

import { articleByHref, formatArticleDate } from '@/lib/articles'
import { TOOL_AUTHOR } from '@/lib/tools'

/**
 * The byline for a refreshed /resources article, in the same form as the one
 * under each calculator (components/ToolExplainer.tsx): who wrote it, linked to
 * /about where a reader can check, and when it was last updated.
 *
 * Reads the dates from lib/articles.ts, the same fields the BlogPosting schema
 * and the sitemap use, so the visible "Last updated" cannot disagree with the
 * `dateModified` Google sees.
 */
export function ArticleByline({ href }: { href: string }) {
  const article = articleByHref(href)
  if (!article) return null
  const updated = article.dateModified ?? article.datePublished
  return (
    <p className="mb-4 text-sm leading-relaxed text-gray-500">
      By{' '}
      <Link href={TOOL_AUTHOR.href} className="font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-800">
        {TOOL_AUTHOR.name}
      </Link>
      , {TOOL_AUTHOR.role}
      {updated && (
        <>
          {' · '}
          <span className="whitespace-nowrap">
            Last updated <time dateTime={updated}>{formatArticleDate(updated)}</time>
          </span>
        </>
      )}
      {' · '}
      <span className="whitespace-nowrap">{article.readMinutes} min read</span>
    </p>
  )
}
