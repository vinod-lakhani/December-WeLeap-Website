/**
 * /parents: the "send it to my grad" page.
 *
 * A parent never signs up and never gives us their kid's number or email.
 * They send a link from their own phone, so the message arrives from someone
 * the kid knows, and we hold no third party's contact details (a text from us
 * to a number a parent typed in would need the kid's own consent).
 *
 * Attribution for the kid's side rides on the link: the kid lands on /get,
 * and /get's existing store-tap tracking does the rest. utm_term carries the
 * channel the PARENT came from (meta, linkedin, substack), so a forward can be
 * traced back to the ad or post that started it.
 */

export const SITE_ORIGIN = 'https://weleap.ai'

/** Channels a parent can arrive from. Anything else is recorded as 'other'. */
const KNOWN_PARENT_SOURCES = ['meta', 'linkedin', 'substack', 'email', 'direct'] as const

export function parentSource(raw: string | null | undefined): string {
  const v = (raw ?? '').trim().toLowerCase()
  if (!v) return 'direct'
  return (KNOWN_PARENT_SOURCES as readonly string[]).includes(v) ? v : 'other'
}

/** The link the kid receives. Always points at /get, never at this page. */
export function kidLink(source: string): string {
  const p = new URLSearchParams({
    utm_source: 'parent_fwd',
    utm_medium: 'referral',
    utm_campaign: 'parents_holiday',
    utm_content: 'parent_fwd',
    utm_term: parentSource(source),
  })
  return `${SITE_ORIGIN}/get?${p.toString()}`
}

/** The note the parent sends. Plain words, no em dashes, private to the kid. */
export const KID_NOTE =
  "Saw this and thought of you. It's a free app that shows how each paycheck splits into bills, savings and spending, and gives you one clear money move a week. It's private to you."

export const EMAIL_SUBJECT = 'For your first paychecks'

export function smsHref(link: string): string {
  // `sms:?&body=` is the form both iOS and Android accept.
  return `sms:?&body=${encodeURIComponent(`${KID_NOTE} ${link}`)}`
}

export function mailtoHref(link: string): string {
  return `mailto:?subject=${encodeURIComponent(EMAIL_SUBJECT)}&body=${encodeURIComponent(`${KID_NOTE}\n\n${link}`)}`
}
