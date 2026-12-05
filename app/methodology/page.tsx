import type { Metadata } from 'next'
import Link from 'next/link'
import { DEFAULT_OG_IMAGE } from '@/lib/og-image'
import { PageShell, Section, Container, SiteFooter } from '@/components/layout'
import { FREE_TOOLS, TOOL_AUTHOR, TOOL_COUNT_WORD } from '@/lib/tools'
import { METHODOLOGY_UPDATED, methodBySlug } from '@/lib/methodology'
import { formatArticleDate } from '@/lib/articles'

const DESCRIPTION =
  'The assumptions and sources behind each WeLeap calculator: tax brackets, 401(k) and HSA limits, rent data and the rules we chose ourselves.'

export const metadata: Metadata = {
  title: 'How we calculate',
  description: DESCRIPTION,
  alternates: { canonical: '/methodology' },
  openGraph: {
    // Written out in full: `openGraph.title` does not inherit the root
    // layout's `%s | WeLeap` template.
    title: 'How we calculate | WeLeap',
    description: DESCRIPTION,
    url: '/methodology',
    images: [DEFAULT_OG_IMAGE],
  },
}

const LINK = 'font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-800'

/**
 * One section per calculator, in the /tools order, each anchored at the
 * tool's slug for the "How we calculate this" link under every calculator.
 *
 * The method lives here rather than inline on the tool pages, so a phone
 * visitor reaches the calculator first. The content is in lib/methodology.ts,
 * built from the same constants the calculators read.
 */
export default function MethodologyPage() {
  return (
    <PageShell className="bg-canvas">
      <Section variant="canvas" isHero>
        <Container maxWidth="narrow">
          <h1 className="text-balance text-[clamp(2.2rem,4vw,3.4rem)] font-extrabold leading-[1.06] tracking-[-0.035em] text-ink">
            How we calculate
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-subtle">
            What each of our {TOOL_COUNT_WORD} free calculators assumes, and where its numbers come from. We list a
            source only if the calculator uses it. Where a rule is our own, we say so.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-subtle">
            Written by{' '}
            <Link href={TOOL_AUTHOR.href} className={LINK}>
              {TOOL_AUTHOR.name}
            </Link>
            , {TOOL_AUTHOR.role} ·{' '}
            <span className="whitespace-nowrap">
              Last updated <time dateTime={METHODOLOGY_UPDATED}>{formatArticleDate(METHODOLOGY_UPDATED)}</time>
            </span>
          </p>

          <nav aria-label="Calculators on this page" className="mt-8">
            <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
              {FREE_TOOLS.map((tool) => (
                <li key={tool.slug}>
                  <a href={`#${tool.slug}`} className={LINK}>
                    {tool.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </Container>
      </Section>

      <Section variant="white">
        <Container maxWidth="narrow">
          <div className="space-y-14 md:space-y-16">
            {FREE_TOOLS.map((tool) => {
              const method = methodBySlug(tool.slug)
              if (!method) return null
              return (
                <section key={tool.slug} id={tool.slug} aria-labelledby={`${tool.slug}-h`} className="scroll-mt-24">
                  <h2
                    id={`${tool.slug}-h`}
                    className="text-balance text-[clamp(1.5rem,2.4vw,1.9rem)] font-extrabold leading-tight tracking-[-0.02em] text-ink"
                  >
                    {tool.name}
                  </h2>
                  <p className="mt-2 text-base text-subtle">
                    {tool.question}{' '}
                    <Link href={tool.href} className={LINK}>
                      Open the calculator
                    </Link>
                  </p>

                  <h3 className="mt-6 text-lg font-semibold text-ink">What it assumes</h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-relaxed text-subtle">
                    {method.assumptions.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>

                  <h3 className="mt-6 text-lg font-semibold text-ink">Sources</h3>
                  {method.sources.length > 0 ? (
                    <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-relaxed text-subtle">
                      {method.sources.map((s) => (
                        <li key={s.href}>
                          <a href={s.href} className={LINK}>
                            {s.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-base leading-relaxed text-subtle">
                      No outside data. These are our own rules, written out above so you can check them.
                    </p>
                  )}
                </section>
              )
            })}
          </div>
        </Container>
      </Section>

      <SiteFooter />
    </PageShell>
  )
}
