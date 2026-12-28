import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = readFileSync(join(process.cwd(), 'components/GetRedirect.tsx'), 'utf8')
const page = readFileSync(join(process.cwd(), 'app/get/page.tsx'), 'utf8')

/**
 * /get stopped redirecting, and the reasons are specific enough to pin.
 *
 * Campaign 2 sent 45 US visitors here on 6-7 Oct. The page redirected to the
 * store on load and Apple counted 2 product page views from 13 redirects — the
 * other 11 never arrived. A script-driven navigation out of Meta's in-app
 * browser lands on Apple's web PREVIEW rather than the App Store app, so the
 * campaign token is lost and most people swipe back.
 *
 * Every assertion here is one of the things that fixed it. They read as
 * pedantic until somebody re-adds a redirect "just for iOS" and the campaign
 * silently stops converting again.
 */
describe('no automatic redirect, on any device', () => {
  it('never navigates by script on load', () => {
    expect(src).not.toMatch(/window\.location\.replace/)
    expect(src).not.toMatch(/setTimeout\([^)]*location/)
  })

  it('fires nothing on load — not the pixel, not PostHog', () => {
    /**
     * `Lead` used to fire on page load, so Meta was optimising for "tapped the
     * ad" rather than "intended to install". Those are very different
     * populations and only one is worth paying for.
     */
    const effects = [...src.matchAll(/useEffect\(\(\) => \{([\s\S]*?)\}, \[/g)].map((m) => m[1]).join(' ')
    expect(effects).not.toContain('fbq(')
    expect(effects).not.toContain('store_link_clicked')
  })
})

describe('the button', () => {
  it('is a real anchor with the store URL already in its href', () => {
    /**
     * The whole fix. An in-app browser hands off to the App Store app on a
     * genuine link activation and does not when script navigates — so the href
     * has to be present, not assigned later.
     */
    expect(src).toMatch(/<a\s+href=\{storeHref\}/)
    expect(src).toMatch(/onClick=\{\(\) => onStoreTap\(storeName, storeHref\)\}/)
  })

  it('is resolved from the request, not after hydration', () => {
    // The device comes from the User-Agent header on the server, so the right
    // button ships in the HTML. A href that appears only after hydration is a
    // script navigation for anyone who taps immediately.
    expect(page).toMatch(/headers\(\)\.get\('user-agent'\)/)
    expect(page).toMatch(/function deviceFromUserAgent/)
    expect(src).toMatch(/const device = initialDevice/)
  })

  it('says the right thing per store, naming the destination', () => {
    // "Get the app" did not say where the button went, on a page whose only
    // job is that one tap. The label now names the store on both platforms.
    expect(src).toMatch(/device === 'ios' \? 'Download on the App Store' : 'Get it on Google Play'/)
    expect(src).toMatch(/Free to start\./)
  })

  it('does not ask for bank access before anything is installed', () => {
    /**
     * "Connect your accounts" was in the spec and is cut. Naming the biggest
     * commitment the product asks for, to somebody who has not installed it
     * yet, answers a question they have not reached and is the answer most
     * likely to end the visit. On a page paid traffic lands on, that is the
     * expensive kind of honesty.
     */
    // Comments stripped first: the component explains WHY the line is gone,
    // and that explanation necessarily contains the words. An earlier version
    // of this test matched its own rationale and failed on a correct file.
    const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const body = codeOnly.slice(codeOnly.indexOf('<main'))
    expect(body).not.toMatch(/Connect your accounts/)
  })
})

describe('the tap', () => {
  it('sends both events with one shared id', () => {
    // So a Conversions API copy can dedupe against the pixel later.
    const handler = src.slice(src.indexOf('const onStoreTap'), src.indexOf('/* ── Phones'))
    expect(handler).toMatch(/const eventId = newEventId\(\)/)
    expect(handler).toMatch(/fbq\('track', 'Lead', \{ content_name: appStoreCampaignToken\(appleUtm\) \}, \{ eventID: eventId \}\)/)
    expect(handler).toMatch(/event_id: eventId/)
    expect(handler).toMatch(/trigger: 'tap'/)
    expect(handler).toMatch(/platform: device/)
    // One id per tap, used by both calls.
    expect((handler.match(/newEventId\(\)/g) ?? []).length).toBe(1)
  })

  it('never blocks the navigation on an analytics call', () => {
    /**
     * The anchor's default action is what opens the store. Awaiting a beacon
     * before letting it go would be paying for our own friction — the same
     * mistake the old redirect made from the other direction.
     */
    const handler = src.slice(src.indexOf('const onStoreTap'), src.indexOf('/* ── Phones'))
    expect(handler).not.toMatch(/await/)
    expect(handler).not.toMatch(/preventDefault/)
    expect(handler).toMatch(/\.catch\(\(\) => \{\}\)/)
  })

  it('keeps the property names saved insights already read', () => {
    // store/source/campaign/device/medium/content/term/store_url/event_id were
    // there before. platform and trigger are added, not swapped in.
    for (const key of ['store,', 'source:', 'campaign:', 'device,', 'medium:', 'content:', 'term:', 'store_url:', 'event_id:']) {
      expect(src, key).toContain(key)
    }
  })
})

describe('desktop', () => {
  it('keeps the QR and routes badge taps through the same handler', () => {
    // Otherwise the two surfaces report the same action under different
    // events, and a desktop install goes missing from the phone's funnel.
    expect(src).toMatch(/qr-get-app\.png/)
    expect(src).toMatch(/onStoreClick=\{onStoreTap\}/)
  })
})


describe('an untagged visit — somebody typing weleap.ai/get', () => {
  /**
   * The asymmetry is the point, so it is pinned rather than left to a comment.
   */
  it('labels it `direct` for Apple, which has no row without a token', () => {
    /**
     * Every untagged store link on the site falls back to `launch`, so a typed
     * /get and a homepage badge tap land in the same App Store Connect row and
     * cannot be told apart. This page gets its own word.
     */
    expect(src).toMatch(/const appleUtm: StoreUtm = hasAnyUtm\(utm\) \? utm : \{ utm_campaign: 'direct' \}/)
    expect(src).toMatch(/appStoreUrl\(appleUtm[,)]/)
  })

  it('leaves Play alone, which already has an organic bucket', () => {
    /**
     * The old /get carried a note worth keeping: "we never invent
     * 'direct'/'none' placeholders, they would pollute the store reports."
     * Inventing utm_campaign=direct here would move genuinely organic installs
     * into a campaign that does not exist and overstate paid acquisition.
     */
    expect(src).toMatch(/playStoreUrl\(utm\)/)
    expect(src).not.toMatch(/playStoreUrl\(appleUtm\)/)
  })

  it('keeps the PostHog event honest', () => {
    // There was no campaign, and our own analytics can represent that.
    expect(src).toMatch(/campaign: utm\.utm_campaign \?\? ''/)
  })

  it('sends Meta the same token the href carries', () => {
    expect(src).toMatch(/content_name: appStoreCampaignToken\(appleUtm\)/)
  })
})

describe('the product tour on phones', () => {
  const phone = (() => {
    const s = readFileSync(join(process.cwd(), 'components/GetRedirect.tsx'), 'utf8')
    const code = s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    return code.slice(code.indexOf('if (isPhone && !androidWaiting)'), code.indexOf('const desktopCopy'))
  })()

  it('keeps the store button above the video', () => {
    // The button is what has to clear the in-app fold. The tour goes under it.
    expect(phone.indexOf('href={storeHref}')).toBeGreaterThan(-1)
    expect(phone.indexOf('href={storeHref}')).toBeLessThan(phone.indexOf('<ProductTourVideo'))
  })

  it('repeats the same real anchor after the video, and says which one was tapped', () => {
    // The third store link, "Open WeLeap", is not an install button.
    const anchors = phone.match(/<a\s+href=\{storeHref\}\s+onClick=\{\(\) => onStoreTap/g) ?? []
    expect(anchors).toHaveLength(2)
    expect(phone).toMatch(/onClick=\{\(\) => onStoreTap\(storeName, storeHref, 'after_video'\)\}/)
    expect(phone.indexOf("'after_video'")).toBeGreaterThan(phone.indexOf('<ProductTourVideo'))
  })
})

describe('back from the store', () => {
  const bar = src.slice(src.indexOf('{showOpenApp && ('), src.indexOf('<Image'))

  it('only shows after a store tap, and survives a reload of the tab', () => {
    expect(src).toMatch(/useState\(false\)/)
    expect(src).toMatch(/visibilityState === 'visible' && storeTapped\(\)/)
    const handler = src.slice(src.indexOf('const onStoreTap'), src.indexOf('/* ── Phones'))
    expect(handler).toMatch(/rememberStoreTap\(\)/)
  })

  it('links to the store page and is not counted as a new store tap or Lead', () => {
    // Meta optimises on Lead. Opening an app they already have is not one.
    expect(bar).toMatch(/href=\{storeHref\}/)
    expect(bar).toMatch(/get_open_app_tapped/)
    expect(bar).not.toMatch(/onStoreTap/)
    expect(bar).not.toMatch(/fbq\(/)
  })
})
