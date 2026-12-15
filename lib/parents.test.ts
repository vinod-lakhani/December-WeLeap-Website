import { describe, expect, it } from 'vitest'

import { KID_NOTE, kidLink, mailtoHref, parentSource, smsHref } from './parents'

describe('parents share link', () => {
  it('always sends the kid to /get with the parent_fwd tags', () => {
    const url = new URL(kidLink('meta'))
    expect(url.pathname).toBe('/get')
    expect(url.searchParams.get('utm_source')).toBe('parent_fwd')
    expect(url.searchParams.get('utm_content')).toBe('parent_fwd')
    expect(url.searchParams.get('utm_term')).toBe('meta')
  })

  it('keeps unknown or missing parent channels out of the tags', () => {
    expect(parentSource(undefined)).toBe('direct')
    expect(parentSource('LinkedIn')).toBe('linkedin')
    expect(parentSource('<script>')).toBe('other')
  })

  it('puts the note and link in the text and email bodies', () => {
    const link = kidLink('substack')
    expect(decodeURIComponent(smsHref(link))).toContain(KID_NOTE)
    expect(decodeURIComponent(mailtoHref(link))).toContain(link)
  })

  it('writes the note without em dashes', () => {
    expect(KID_NOTE).not.toMatch(/—/)
  })
})
