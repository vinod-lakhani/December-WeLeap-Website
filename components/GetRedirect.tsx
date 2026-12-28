'use client';

/**
 * /get — a landing page on every device. It used to redirect.
 *
 * WHY IT STOPPED REDIRECTING. Campaign 2 sent 45 US visitors here on 6-7 Oct.
 * On phones the page redirected to the store on load, and Apple counted 2
 * product page views from 13 redirects — the other 11 never arrived. A
 * script-driven navigation out of Meta's in-app browser lands on Apple's web
 * PREVIEW of the listing rather than the App Store app, so the campaign token
 * is lost and most people swipe back.
 *
 * A real anchor is what makes Instagram and Facebook hand off to the App Store
 * app. So: no auto-redirect, no timer, no interstitial. One <a href> with the
 * store URL already in it, and the href is resolved on the SERVER from the
 * request's User-Agent and query string, because an href that only appears
 * after hydration is a script navigation for anybody who taps immediately.
 *
 * It also moves the events. `Lead` and `store_link_clicked` used to fire on
 * load, which meant Meta was optimising for "tapped the ad" rather than
 * "intended to install" — the two are very different populations and only one
 * of them is worth paying for. Both now fire on the tap.
 *
 * Desktop: a QR to scan, the store badges, and a link to the web app. There is
 * no store to send a computer to.
 *
 * THE PRODUCT TOUR (31 Oct 2026). A 30-second silent clip of the app sits
 * under the store button on phones — in the slot the per-ad proof screenshot
 * used to hold — with a second store button after it, because the clip ends
 * on the install ask and anybody who watched to the end is looking at the
 * bottom of the page, not the top. On desktop it sits beside the QR code. The
 * button stays above the 560 px fold of an in-app browser on every phone
 * layout; that rule is older than the video and is not traded for it.
 */
import Image from 'next/image';
import { useEffect, useState } from 'react';

import { track } from '@/lib/analytics';
import {
  STORE_AVAILABLE,
  WEB_APP_URL,
  appStoreCampaignToken,
  appStoreUrl,
  cleanUtm,
  playStoreUrl,
  productPageFor,
  type StoreUtm,
} from '@/lib/stores';
import { appLink } from '@/lib/app-link';
import { pitchFor } from '@/lib/get-pitch';
import { fbq } from '@/lib/meta-pixel';
import { getUtmParams, parseUtm } from '@/lib/utm-storage';

import { ProductTourVideo } from './ProductTourVideo';
import { StoreBadges } from './StoreBadges';

export type GetDevice = 'ios' | 'android' | 'desktop';

function newEventId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const STORE_TAPPED_KEY = 'get_store_tapped';

function storeTapped(): boolean {
  try {
    return sessionStorage.getItem(STORE_TAPPED_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberStoreTap(): void {
  try {
    sessionStorage.setItem(STORE_TAPPED_KEY, '1');
  } catch {
    /* storage blocked: the page stays as it was */
  }
}

const hasAnyUtm = (u: StoreUtm) => Object.values(u).some(Boolean);

export interface GetRedirectProps {
  /** Device from the request User-Agent, so the button is right in the HTML. */
  initialDevice: GetDevice;
  /** UTMs from the request URL. The client adds the sessionStorage fallback. */
  initialUtm: StoreUtm;
}

export function GetRedirect({ initialDevice, initialUtm }: GetRedirectProps) {
  const device = initialDevice;

  /**
   * URL first, then the per-tab store.
   *
   * Every paid click arrives tagged, so the server render is already correct
   * for the traffic this page exists to serve. The fallback matters for a
   * same-tab return with no query string — somebody who came through /bio,
   * read a tool, and then came back here.
   */
  const [utm, setUtm] = useState<StoreUtm>(initialUtm);
  useEffect(() => {
    if (hasAnyUtm(initialUtm)) return;
    const stored = cleanUtm(parseUtm(getUtmParams()));
    if (hasAnyUtm(stored)) setUtm(stored);
  }, [initialUtm]);

  /** The web-app link, with attribution. Client-only: appLink reads storage. */
  const [webHref, setWebHref] = useState(WEB_APP_URL);
  useEffect(() => {
    setWebHref(appLink(''));
  }, []);

  /**
   * Back from the store: ask them to open the app.
   *
   * About 3 in 10 downloads are never opened (Dec 2026), and many people land
   * back on this page after the store tap. The tap is remembered for the tab,
   * because in-app browsers often reload the page on the way back.
   */
  const [backFromStore, setBackFromStore] = useState(false);
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible' && storeTapped()) setBackFromStore(true);
    };
    check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
    };
  }, []);

  const playLive = STORE_AVAILABLE.googlePlay;

  /**
   * An untagged visit — somebody typing weleap.ai/get — is labelled `direct`
   * for Apple and left alone for Play. The asymmetry is deliberate.
   *
   * APPLE NEEDS A TOKEN. App Store Connect has no row at all without a `ct`,
   * so the choice is which word, not whether. Today every untagged store link
   * on the site falls back to `launch`, which means a typed /get and a badge
   * tap on the homepage land in the same row and cannot be told apart. Giving
   * this page its own `direct` separates the traffic that deliberately came
   * here from the traffic that drifted into a badge.
   *
   * PLAY MUST NOT BE GIVEN ONE. The old /get carried a note worth keeping:
   * "we never invent 'direct'/'none' placeholders, they would pollute the
   * store reports." That is right for Play, which already has an organic
   * bucket — inventing utm_campaign=direct would move genuinely organic
   * installs into a campaign that does not exist and overstate paid
   * acquisition. Apple has no equivalent bucket, which is the whole reason the
   * two are treated differently.
   *
   * The PostHog event is left honest either way: campaign stays empty, because
   * there was no campaign and our own analytics can represent that.
   */
  const appleUtm: StoreUtm = hasAnyUtm(utm) ? utm : { utm_campaign: 'direct' };
  // Meta traffic sees the "Meta paycheck" custom product page (see PRODUCT_PAGES).
  const productPage = productPageFor(utm);
  const hrefs = { appStore: appStoreUrl(appleUtm, undefined, productPage), googlePlay: playStoreUrl(utm) };
  const androidWaiting = device === 'android' && !playLive;
  const isPhone = device === 'ios' || device === 'android';

  const pitch = pitchFor(utm);
  const storeHref = device === 'ios' ? hrefs.appStore : playLive ? hrefs.googlePlay : '';
  const storeName: 'app_store' | 'google_play' | 'google_play_coming_soon' | 'none' =
    device === 'ios'
      ? 'app_store'
      : device === 'android'
        ? playLive
          ? 'google_play'
          : 'google_play_coming_soon'
        : 'none';

  /**
   * One tap, two events, one id.
   *
   * Neither call blocks the navigation. The anchor's default action is what
   * opens the store app, and holding it back to be sure a beacon landed would
   * be paying for our own friction — the same mistake the old redirect made in
   * the other direction.
   */
  /**
   * `position` says which of the two phone buttons it was: the one under the
   * headline, or the one under the video. Added beside the existing
   * properties, never in place of one — saved insights read those.
   */
  const onStoreTap = (store: typeof storeName, href: string, position: 'top' | 'after_video' = 'top') => {
    const eventId = newEventId();
    rememberStoreTap();

    /**
     * content_name carries campaign_content so Meta can tell the ad sets
     * apart. The dataset is in Meta's "Financial service" category, which runs
     * restricted: custom parameters may be stripped client-side. The eventID
     * survives regardless, which is what a Conversions API copy dedupes on,
     * and the per-UTM detail is on PostHog's event below either way.
     */
    fbq('track', 'Lead', { content_name: appStoreCampaignToken(appleUtm) }, { eventID: eventId });

    // Property names unchanged from the load-time version on purpose — saved
    // insights read them. `trigger` and `platform` are added, not swapped in.
    track('store_link_clicked', {
      store,
      source: utm.utm_source ?? '',
      campaign: utm.utm_campaign ?? '',
      device,
      platform: device,
      medium: utm.utm_medium ?? '',
      content: utm.utm_content ?? '',
      term: utm.utm_term ?? '',
      store_url: href,
      event_id: eventId,
      trigger: 'tap',
      position,
      // Custom product page id on the App Store link, or 'none' for the default listing.
      product_page: store === 'app_store' && productPage ? productPage : 'none',
    }).catch(() => {});
  };

  const openAppProps = {
    store: storeName,
    device,
    source: utm.utm_source ?? '',
    campaign: utm.utm_campaign ?? '',
    content: utm.utm_content ?? '',
  };
  const showOpenApp = isPhone && !androidWaiting && backFromStore;
  useEffect(() => {
    if (showOpenApp) track('get_open_app_shown', openAppProps).catch(() => {});
    // Once per page load, with the tags the visit had when the bar appeared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showOpenApp]);

  /* ── Phones: one screen, one button ──────────────────────────────────── */
  if (isPhone && !androidWaiting) {
    return (
      <main className={`mx-auto flex min-h-screen w-full max-w-[460px] flex-col px-5 pb-10 ${showOpenApp ? 'pt-24' : 'pt-5'}`}>
        {/* Goes to the store page, not weleap.app: Meta's in-app browsers can
            block links that open an app, while the store page shows "Open" to
            whoever has it and the download to whoever does not. No `Lead` and
            no store_link_clicked here: this is not a second install intent.
            At the top because the cookie notice owns the bottom. */}
        {showOpenApp && (
          <div role="status" className="fixed inset-x-0 top-0 z-40 border-b border-hairline bg-white shadow-card">
            <div className="mx-auto flex w-full max-w-[460px] items-center justify-between gap-3 px-5 py-3">
              <p className="min-w-0 text-[14px] leading-snug text-subtle">
                <span className="block text-[16px] font-bold text-ink">Got the app?</span>
                Tap Open on the next screen.
              </p>
              <a
                href={storeHref}
                onClick={() => {
                  track('get_open_app_tapped', openAppProps).catch(() => {});
                }}
                className="shrink-0 rounded-xl bg-[#386641] px-5 py-3 text-[16px] font-bold text-white active:bg-[#2d5235]"
              >
                Open WeLeap
              </a>
            </div>
          </div>
        )}
        <Image
          src="/images/weleap-logo.png"
          alt="WeLeap"
          width={2972}
          height={845}
          sizes="104px"
          priority
          className="h-[30px] w-auto self-start"
        />

        {/* Headline and sub-head come from the ad's own slugs. "Connect your
            accounts" was the spec's first line and stays cut: naming the
            biggest commitment the product asks for, before somebody has
            installed anything, answers a question nobody has reached yet. */}
        <h1 className="mt-7 text-[30px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink">
          {pitch.headline}
        </h1>

        <p className="mt-4 text-[16.5px] leading-relaxed text-subtle">{pitch.sub}</p>

        {/* A real anchor with a real href. This is the whole point: an in-app
            browser hands off to the store app on a genuine link activation and
            does not when script navigates.

            The label names the store rather than saying "Get the app". A green
            rectangle does not tell anyone where it goes, and this is the only
            tappable thing on the page — the one question it has to answer is
            what happens next. */}
        <a
          href={storeHref}
          onClick={() => onStoreTap(storeName, storeHref)}
          className="mt-8 block w-full rounded-xl bg-[#386641] px-6 py-4 text-center text-[17px] font-bold text-white shadow-card active:bg-[#2d5235]"
        >
          {device === 'ios' ? 'Download on the App Store' : 'Get it on Google Play'}
        </a>
        <p className="mt-2.5 text-center text-[13.5px] text-subtle">Free to start. Connecting a bank is optional.</p>

        {/* Proof under the button. Since 3 Nov 2026 the 9-second paycheck loop,
            not the 30-second tour: almost nobody watched the tour past a
            quarter. Before that, a still screenshot.
            Below the button, never above it: at 390x560 — an in-app browser
            with its chrome — the button has to stay above the fold, and the
            top of the clip still lands inside it, which is enough for it to
            start playing (see ProductTourVideo). Sized by aspect ratio so the
            box is reserved and nothing below it moves while it loads. */}
        <div className="mt-7 flex flex-col items-center gap-2.5">
          <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#386641]">Your paycheck, split</p>
          <ProductTourVideo
            placement="get_phone"
            clip="paycheck"
            className="w-[260px] rounded-[28px] shadow-[0_12px_32px_rgba(16,32,26,0.18)]"
          />
        </div>

        {/* The clip ends on the install ask. Whoever watched it is at the
            bottom of the page, so the same anchor, same href, sits here too. */}
        <a
          href={storeHref}
          onClick={() => onStoreTap(storeName, storeHref, 'after_video')}
          className="mt-6 block w-full rounded-xl bg-[#386641] px-6 py-4 text-center text-[17px] font-bold text-white shadow-card active:bg-[#2d5235]"
        >
          {device === 'ios' ? 'Download on the App Store' : 'Get it on Google Play'}
        </a>
        <p className="mt-2.5 text-center text-[13.5px] text-subtle">Free to start. Connecting a bank is optional.</p>
      </main>
    );
  }

  /* ── Desktop, and Android while Play is not live ─────────────────────── */
  const desktopCopy = (
    <div className={androidWaiting ? 'flex flex-col items-center gap-2' : 'flex flex-col items-center gap-2.5 md:items-start'}>
      <h1 className={androidWaiting ? 'text-2xl font-extrabold tracking-tight text-ink' : 'text-[28px] font-extrabold leading-tight tracking-tight text-ink md:text-[34px]'}>
        {androidWaiting ? 'WeLeap for Android is coming soon' : 'Get the mobile app'}
      </h1>
      <p className="max-w-sm text-[15px] leading-relaxed text-subtle md:max-w-[420px] md:text-[16px]">
        {androidWaiting
          ? 'The Android app is in Google Play review. Use WeLeap on the web for now (same account, same plan) and it will carry straight over to the app.'
          : 'Every week WeLeap names one money move, with the dollar amount, ready to act on. Scan the code with your phone’s camera to download it.'}
      </p>
    </div>
  );

  const webLink = (
    <a
      href={webHref}
      className={
        androidWaiting
          ? 'inline-flex items-center justify-center rounded-xl bg-brand-700 px-6 py-3.5 text-[15px] font-bold text-white hover:bg-brand-800'
          : 'text-sm font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-800'
      }
    >
      {androidWaiting ? 'Open WeLeap on the web' : 'Or open WeLeap on the web →'}
    </a>
  );

  // Dormant since Play went live (2 Oct): no store to point at, so no tour.
  if (androidWaiting) {
    return (
      <main className="flex min-h-[70vh] flex-col items-center justify-center gap-6 px-6 text-center">
        {desktopCopy}
        {webLink}
      </main>
    );
  }

  /**
   * Two columns from `md` up: the tour in a phone frame, the scan-and-badges
   * beside it. Below `md` — a narrow desktop window — they stack, tour last,
   * so the QR code is what a cramped window shows first.
   */
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-10 px-6 py-12 text-center md:flex-row md:gap-20 md:text-left">
      <div className="order-2 rounded-[44px] bg-ink p-3 shadow-[0_24px_60px_rgba(16,32,26,0.22)] md:order-none">
        <ProductTourVideo placement="get_desktop" className="w-[260px] rounded-[34px] md:w-[330px]" />
      </div>

      <div className="flex flex-col items-center gap-6 md:items-start">
        {desktopCopy}
        <div className="flex flex-col items-center gap-5 md:flex-row">
          <div className="rounded-2xl border border-hairline bg-white p-3.5 shadow-sm">
            <Image
              src="/badges/qr-get-app.png"
              alt="Scan to download the WeLeap app"
              width={200}
              height={200}
              className="h-40 w-40"
              unoptimized
              priority
            />
          </div>
          <StoreBadges
            placement="get_page"
            className="flex-col items-center justify-center md:items-start"
            hrefs={hrefs}
            onStoreClick={onStoreTap}
          />
        </div>
        {webLink}
      </div>
    </main>
  );
}
