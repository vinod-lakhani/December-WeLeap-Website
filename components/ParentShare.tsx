'use client'

import { useEffect, useState } from 'react'

import { track } from '@/lib/analytics'
import { fbq } from '@/lib/meta-pixel'
import { KID_NOTE, kidLink, mailtoHref, parentSource, smsHref } from '@/lib/parents'

type Method = 'native' | 'sms' | 'email' | 'copy_link'

/**
 * The one action on /parents.
 *
 * On a phone with the share sheet, one button opens it with the note and the
 * link. Without it (most desktops, some in-app browsers) the same action is
 * offered as Text, Email and Copy, which are plain links that work before
 * hydration.
 *
 * The Meta Lead fires on the tap, not on a completed send: the share sheet and
 * sms: give no reliable signal that anything was sent. It is the event the
 * parent campaign optimizes for, so it is named in content_name to keep it
 * apart from /get's store-tap Lead in Events Manager.
 */
export function ParentShare() {
  const [source, setSource] = useState('direct')
  const [canNativeShare, setCanNativeShare] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setSource(parentSource(params.get('utm_source')))
    setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function')
  }, [])

  const link = kidLink(source)

  const record = (method: Method) => {
    fbq('track', 'Lead', { content_name: 'parent_share' })
    track('parent_share_clicked', { method, parent_source: source })
  }

  const onNative = async () => {
    record('native')
    try {
      await navigator.share({ text: KID_NOTE, url: link })
    } catch {
      /* dismissed: the tap is still recorded, the send is not knowable */
    }
  }

  const onCopy = async () => {
    record('copy_link')
    try {
      await navigator.clipboard.writeText(`${KID_NOTE} ${link}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      /* clipboard blocked: the links above still work */
    }
  }

  const primary =
    'flex min-h-14 w-full items-center justify-center rounded-2xl bg-brand px-6 text-[18px] font-bold text-white shadow-sm transition hover:bg-brand-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-200'
  const secondary =
    'flex min-h-12 flex-1 items-center justify-center rounded-xl border border-hairline bg-white px-4 text-[15px] font-semibold text-ink transition hover:border-brand-300'

  return (
    <div>
      {canNativeShare ? (
        <button type="button" onClick={onNative} className={primary}>
          Send it to my grad
        </button>
      ) : (
        <a href={smsHref(link)} onClick={() => record('sms')} className={primary}>
          Send it to my grad
        </a>
      )}

      <div className="mt-3 flex gap-2">
        <a href={smsHref(link)} onClick={() => record('sms')} className={secondary}>
          Text it
        </a>
        <a href={mailtoHref(link)} onClick={() => record('email')} className={secondary}>
          Email it
        </a>
        <button type="button" onClick={onCopy} className={secondary}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <figure className="mt-6 rounded-2xl border border-hairline bg-white p-4">
        <figcaption className="text-[12px] font-semibold uppercase tracking-wide text-subtle">
          What they&apos;ll get from you
        </figcaption>
        <p className="mt-2 text-[15px] leading-relaxed text-ink">{KID_NOTE}</p>
        <p className="mt-1 text-[14px] text-brand">weleap.ai/get</p>
      </figure>
    </div>
  )
}
