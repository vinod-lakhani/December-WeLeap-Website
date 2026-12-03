import type { Metadata } from 'next'
import { PageShell, Section, Container } from '@/components/layout'
import { TextRibbitLink } from '@/components/TextRibbitLink'

/** /text?c=CODE: opens Messages with the first text to Ribbit (see TextRibbitLink). Personal links: never indexed. */
export const metadata: Metadata = {
  title: 'Text Ribbit',
  robots: { index: false, follow: false },
}

const CODE_RE = /^[A-Z0-9]{6}$/

export default function Page({ searchParams }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const raw = searchParams?.c
  const c = (Array.isArray(raw) ? raw[0] : raw ?? '').trim().toUpperCase()
  return (
    <PageShell className="bg-canvas" bare>
      <Section variant="canvas" className="pt-16 pb-16" isHero>
        <Container>
          <TextRibbitLink code={CODE_RE.test(c) ? c : null} />
        </Container>
      </Section>
    </PageShell>
  )
}
