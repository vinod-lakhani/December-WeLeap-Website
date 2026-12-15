import type { Metadata } from 'next'
import Image from 'next/image'

import { ParentShare } from '@/components/ParentShare'
import { DEFAULT_OG_IMAGE } from '@/lib/og-image'

/**
 * /parents: where the parent ads and the parent posts land.
 *
 * One job: get a parent to send the app to their new grad from their own
 * phone. There is no sign-up here and no field for the kid's contact details,
 * on purpose (see lib/parents.ts). The page is static; the parent's channel is
 * read client-side from the URL so the route prerenders and passes the
 * metadata checks like any other page.
 *
 * NOINDEX: it is a campaign landing for paid and posted traffic, not a page
 * built to rank, and the copy speaks to one moment (the holidays).
 */
const TITLE = 'Send your new grad a plan for their paycheck'
const DESCRIPTION =
  'A free app that shows how each paycheck splits into bills, savings and spending. Private to them. Send it from your phone in one tap.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: { index: false, follow: false },
  alternates: { canonical: '/parents' },
  openGraph: {
    title: `${TITLE} | WeLeap`,
    description: DESCRIPTION,
    url: '/parents',
    images: [DEFAULT_OG_IMAGE],
  },
}

const POINTS: { title: string; body: string }[] = [
  {
    title: 'What it does',
    body: 'It connects to their bank, shows how each paycheck splits into bills, savings and spending, and gives them one clear money move each week.',
  },
  {
    title: 'Private to them',
    body: "You won't see their money and there is no parent view. You pass it on, they own it.",
  },
  {
    title: 'Nothing to buy',
    body: 'Free to start. It does not sell them cards, loans or accounts.',
  },
]

export default function ParentsPage() {
  return (
    <main className="flex min-h-screen flex-col bg-canvas px-4 pb-12 pt-6 sm:pt-14">
      <div className="mx-auto w-full max-w-[480px]">
        <Image
          src="/images/weleap-logo.png"
          alt="WeLeap"
          width={148}
          height={42}
          priority
          className="h-[34px] w-auto"
        />

        <p className="mt-8 text-[13px] font-bold uppercase tracking-wide text-brand">For parents of new grads</p>
        <h1 className="mt-2 text-[34px] font-extrabold leading-[1.1] tracking-tight text-ink sm:text-[40px]">
          Their first paycheck is coming. <span className="text-brand">Send them a plan.</span>
        </h1>
        <p className="mt-4 text-[16px] leading-relaxed text-ink-soft">
          Home for the holidays? Send WeLeap to your grad from your phone. It takes one tap, and the message comes from you.
        </p>

        <div className="mt-7">
          <ParentShare />
        </div>

        <ul className="mt-8 space-y-4">
          {POINTS.map((p) => (
            <li key={p.title} className="rounded-2xl bg-white p-4">
              <p className="text-[15px] font-bold text-ink">{p.title}</p>
              <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{p.body}</p>
            </li>
          ))}
        </ul>

        <footer className="mt-10 border-t border-hairline pt-6 text-center">
          <p className="text-[14.5px] font-semibold text-ink">Small decisions. Bigger futures.</p>
        </footer>
      </div>
    </main>
  )
}
