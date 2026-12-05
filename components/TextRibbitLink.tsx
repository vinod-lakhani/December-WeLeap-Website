'use client'

import { useEffect, useState } from 'react'
import { track } from '@/lib/analytics'
import { RIBBIT_APP_URL } from '@/lib/ribbit/appLink'

/** Ribbit's iMessage line (dev3 RIBBIT_LINE_PHONE). */
const LINE = '+14155954182'
const LINE_DISPLAY = '(415) 595-4182'

/** The first text the app's Text Ribbit button prefills; the code maps the sender's number to their account. */
export function firstText(code: string): string {
  return `Hi Ribbit, it's me. Code ${code}`
}

export function smsHref(code: string): string {
  return `sms:${LINE}&body=${encodeURIComponent(firstText(code))}`
}

/**
 * /text?c=CODE: the web hop between an email and Messages. Gmail strips sms: links and their button styling,
 * so the email links here and this page holds the sms: button (Dec 2: the "Text Ribbit" email to chat sign-ups).
 */
export function TextRibbitLink({ code }: { code: string | null }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    track('text_ribbit_link_viewed', { has_code: !!code })
  }, [code])

  if (!code) {
    return (
      <div className="mx-auto max-w-md text-center">
        <h1 className="text-balance text-3xl font-extrabold tracking-[-0.03em] text-ink">This link has expired</h1>
        <p className="mt-4 text-lg leading-relaxed text-subtle">Open WeLeap and tap Text Ribbit for a fresh one.</p>
        <a href={RIBBIT_APP_URL + '/react/'} className="mt-8 inline-block rounded-xl bg-[#386641] px-7 py-4 text-lg font-bold text-white">
          Open WeLeap
        </a>
      </div>
    )
  }

  const message = firstText(code)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
    } catch {
      /* the text is on screen to type */
    }
  }
  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="text-balance text-3xl font-extrabold tracking-[-0.03em] text-ink">Text Ribbit</h1>
      <p className="mt-4 text-lg leading-relaxed text-subtle">Your first text is ready. Send it, then reply YES when Ribbit asks.</p>
      <a
        href={smsHref(code)}
        onClick={() => track('text_ribbit_link_tapped', {})}
        className="mt-8 block rounded-xl bg-[#386641] px-7 py-4 text-lg font-bold text-white"
      >
        Open Messages
      </a>
      <div className="mt-10 rounded-xl border border-black/10 p-5 text-left">
        <p className="text-sm text-subtle">Or text this from your iPhone to <span className="whitespace-nowrap">{LINE_DISPLAY}</span>:</p>
        <p className="mt-2 font-semibold text-ink">{message}</p>
        <button type="button" onClick={copy} className="mt-3 text-sm font-bold text-[#386641]">
          {copied ? 'Copied' : 'Copy text'}
        </button>
      </div>
      <p className="mt-6 text-sm text-subtle">iPhone only for now. Reply STOP any time.</p>
    </div>
  )
}
