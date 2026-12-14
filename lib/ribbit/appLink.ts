/**
 * The link from the Ribbit chat into the WeLeap web app: the contract both sides read.
 *
 * The chat knows most of what onboarding asks (salary or take-home, place, rent, debt, start date, the 401k
 * election), so the app opens with the plan already in, skips the form, and after sign-in asks to connect the
 * bank; it never opens the bank on arrival (spec: "Save My Plan: Chat to App Without the Form"). Every number
 * here comes from the chat's own facts, computed by the tool logic, never typed by the model.
 *
 * The experiment runs on dev3 (decided Oct 26): NEXT_PUBLIC_RIBBIT_APP_URL is the one setting that moves it to
 * production. Attribution (UTMs, click ids, the PostHog id) rides along through appLinkAt, as on every other CTA.
 *
 * Parameters the app reads (all optional except src and why):
 *   src=ribbit_chat   the experiment's flag; nothing else in the app changes without it
 *   why               plan_preview | net_worth (the retire card's "See my net worth"; the app's landing leads with it) | spending_check | shares_savings | plan_invite | account | benefit | rent_answer | score_gap |
 *                     place_check | move_plan | inline_signup (rent arm D's "Use email") | saved_plan (after a chat sign-up; the
 *                     link then carries no plan, the account has it) (which ask was tapped; the app shows plan_preview's
 *                     words for any it doesn't name)
 *   rt                the chat thread id, to stitch the web events to the app
 *   flow              rent | offer | money | general (the startup and first-paycheck flows send offer)
 *   salary            yearly salary, dollars (when given)
 *   takehome          monthly take-home, dollars (net of federal, FICA, state and city tax where known)
 *   state, city       two-letter state; the city or metro as the chat named it
 *   rent              the monthly rent the person picked
 *   rent_low, rent_high   the rent range the chat worked out (the plan when no rent is picked yet)
 *   debt              monthly debt payments
 *   start             working | this_month | next_month | YYYY-MM-DD
 *   upfront           the cash-before-keys target (the top of the upfront range)
 *   percheck          what to move after each paycheck toward it
 *   purpose           cushion | card | future (what the freed-up money is for)
 *   match_rate, match_cap   the 401k match formula as given (percent)
 *   k401_monthly      monthly into the 401k at the elected rate, with the match
 *   k401_cost         its monthly after-tax cost to take-home
 *   worth             the offer's yearly worth on entered terms
 *   saving            a monthly saving amount the person mentioned (general questions)
 *   debt_balance, debt_rate, debt_pay, debt_months   money flow: the biggest debt and the plan for it (payment, months)
 *   debt_kind         money flow: card | loan, when the person said which
 *   debt_now          money flow: what they pay on it today (the card's minimum in the app)
 *   ef_goal           money flow: the emergency fund goal (three months of essentials)
 *   arm               rent: the rent test's arm (control | b | c | d), so the app's events, sign-up included, carry it
 *   split             rent arm D: the plan's savings split, savings_breakdown bucket:monthly pairs ("emergencyFund:295,investing:106")
 *   ef_months         rent arm D: the safety net's months of needs
 *   saved             rent arm D: what they have saved today
 *   places            rent arm B: the rents of the places checked, in order ("1450,1300"); never their names
 *   source            home: the chat in the weleap.ai home page's hero (ChatSurface); absent from /ribbit_chat
 */
import { APP_BASE_URL, appLinkAt } from '@/lib/app-link'
import { APPLE_PROVIDER_TOKEN, PRODUCT_PAGES, appStoreUrl, playStoreUrl } from '@/lib/stores'
import { dAccountPlan, moneyInputs, type Facts, type Flow, type RentArm } from './engine'
import { moneyOrder } from './moneyOrder'

export const RIBBIT_APP_URL = process.env.NEXT_PUBLIC_RIBBIT_APP_URL ?? 'https://dev3.weleap.app'

/** Where the chat is, when it is not /ribbit_chat: the box in the home page's hero (Nov 29). */
export type ChatSurface = 'home'

export type AppReason = 'plan_preview' | 'net_worth' | 'spending_check' | 'shares_savings' | 'plan_invite' | 'account' | 'benefit' | 'rent_answer' | 'score_gap' | 'place_check' | 'move_plan' | 'inline_signup' | 'saved_plan'

const round = (n: number | undefined) => (n === undefined || !Number.isFinite(n) ? undefined : String(Math.round(n)))

/** The plan's numbers as link parameters. Absent facts are left out, never guessed. */
export function ribbitPlanParams(f: Facts, flow: Flow | null, why: AppReason, threadId: string, arm?: RentArm, surface?: ChatSurface): Record<string, string> {
  const money = flow === 'money' ? moneyOrder(moneyInputs(f)) : undefined
  // Rent arm D, once the leaps are answered: the plan as the account would save it (dAccountPlan).
  const d = flow === 'rent' && arm === 'd' && f.savedToday !== undefined ? dAccountPlan(f).answers : undefined
  const split = d?.savingsBreakdown as Record<string, number> | undefined
  const p: Record<string, string | undefined> = {
    src: 'ribbit_chat',
    why,
    rt: threadId || undefined,
    // The app reads rent | offer | money | general: a startup offer and a first paycheck open as an offer, with the pay.
    flow: flow === 'startup' || flow === 'paycheck' ? 'offer' : flow ?? 'general',
    salary: f.takeHomeFrom === 'salary' ? round(f.salary) : undefined,
    takehome: round(f.takeHomeMonthly),
    state: f.stateCode,
    city: f.place,
    rent: round(f.pick),
    rent_low: flow === 'rent' ? round(f.range?.low) : undefined,
    rent_high: flow === 'rent' ? round(f.range?.high) : undefined,
    debt: f.debtMonthly ? round(f.debtMonthly) : undefined,
    start: f.start === 'date' ? f.startDate : f.start,
    upfront: round(f.upfront?.high),
    percheck: round(f.perCheck),
    purpose: f.purpose,
    match_rate: f.match === 'known' ? round(f.matchRatePct) : undefined,
    match_cap: f.match === 'known' ? round(f.matchUpToPct) : undefined,
    k401_monthly: round(f.electionMonthlyIn),
    k401_cost: round(f.electionCost),
    worth: f.match === 'known' ? round(f.value?.totalPackage) : undefined,
    saving: round(f.mentionedSaving),
    debt_balance: money && f.debt ? round(f.debt.balance) : d && f.card ? round(f.card.balance) : undefined,
    debt_rate: money && f.debt ? String(f.debt.aprPct) : d && f.card ? String(f.card.aprPct) : undefined,
    debt_pay: money?.debtPlan ? round(money.debtPlan.payment) : undefined,
    debt_months: money?.debtPlan && Number.isFinite(money.debtPlan.months) ? String(money.debtPlan.months) : undefined,
    debt_kind: money && f.debt?.kind ? f.debt.kind : d && f.card ? 'card' : undefined,
    debt_now: money && f.debt ? round(f.debt.payment) : undefined,
    ef_goal: money ? round(money.emergencyGoal) : undefined,
    arm: flow === 'rent' ? arm : undefined,
    places: flow === 'rent' && f.places?.length ? f.places.map((p) => round(p.rent)).join(',') : undefined,
    // "What's this for?" (Nov 23): which answers lead to an account.
    intent: flow === 'rent' ? f.intent : undefined,
    split: split ? Object.entries(split).map(([k, v]) => `${k}:${Math.round(v)}`).join(',') : undefined,
    ef_months: d ? String(d.efTargetMonths) : undefined,
    saved: d ? round(f.savedToday) : undefined,
    source: surface,
  }
  return Object.fromEntries(Object.entries(p).filter((e): e is [string, string] => e[1] !== undefined && e[1] !== ''))
}

/**
 * The link into the web app from a desktop ask, with attribution. Client-side (attribution reads storage and
 * PostHog).
 *
 * Dec 14 2026: desktop goes to the production web app (APP_BASE_URL, weleap.app), not the dev3 test site
 * (RIBBIT_APP_URL, plan.weleap.app), where 0 of 10 real accounts came back after their first day (31% on
 * production) and only a few chat visitors got past its "Step 2: Connect bank" page. Production does not read the
 * plan yet (that is weleap-advisor #234, on hold), so only the attribution keys go: src, why, rt, flow and source.
 * The plan's numbers stay out of the address. When #234 ships, send ribbitPlanParams whole again.
 */
const ATTRIBUTION_KEYS = ['src', 'why', 'rt', 'flow', 'source'] as const

export function ribbitAppLink(f: Facts, flow: Flow | null, why: AppReason, threadId: string, arm?: RentArm, surface?: ChatSurface): string {
  const all = ribbitPlanParams(f, flow, why, threadId, arm, surface)
  const params = Object.fromEntries(ATTRIBUTION_KEYS.filter((k) => all[k]).map((k) => [k, all[k]]))
  return appLinkAt(APP_BASE_URL, '/react/', params)
}

/**
 * Phones go to the store instead of the web app (decided Nov 4 2026, a deliberate reversal of the Oct 26 "install
 * is never the ask"): since Nov 1, 15 people reached the web sign-in from the chat and none signed up, while iPhone
 * installs sign up at about 41%. The plan does not carry over through an install yet, so on phones every ask says
 * the app, not the plan. Desktop keeps the web app and the plan link above.
 *
 * Campaign = ribbit_<flow> (ribbit_rent, ribbit_offer, ribbit_money, ribbit_general for the picker; ribbit_home_<flow> from
 * the home page's chat): the App Store
 * `ct` alone, so the token reads exactly that, and utm_source=ribbit_chat on Play, which the app reads from the
 * Install Referrer into app_installed. The App Store link shows the "Meta paycheck" product page by name, not by
 * productPageFor's Meta rule: it has the preview video and screenshots, the default listing has neither.
 *
 * The label is each ask's own promise, not the app (Nov 5): with "…in the free app" phone taps fell from 6 of 26
 * to 1 of 31 rent chats that saw the ask. The note under the button and the store's icon on it say where it goes,
 * so a tap still means the person chose the store. A label changes on phones only where its promise is not true
 * after an install: "Save my plan" (the plan does not carry over). Any other ask keeps its own label.
 */
export type AppDestination = 'app_store' | 'google_play' | 'web'

export const STORE_ASK = {
  labels: { plan_preview: 'Build my full plan' } as Partial<Record<AppReason, string>>,
  /** The line an ask sits under, where the web one promises what an install does not (keeping this plan). */
  texts: {
    plan_preview: "Here's your plan as WeLeap would show it. In the app, the rest fills in when you connect your bank.",
  } as Partial<Record<AppReason, string>>,
  note: {
    app_store: 'Free iPhone app. About 3 minutes to set up.',
    google_play: 'Free Android app. About 3 minutes to set up.',
    // Desktop (Dec 14): the production web app, where the plan does not carry over either.
    web: 'Free web app. About 3 minutes to set up.',
  },
} as const

/** A chat ask as a phone shows it: the store's note, and the ask's own label unless STORE_ASK.labels replaces it. */
export function phoneAsk<A extends { label: string; why: AppReason; note?: string }>(
  ask: A,
  destination: AppDestination,
): A {
  return { ...ask, label: STORE_ASK.labels[ask.why] ?? ask.label, note: STORE_ASK.note[destination] }
}

/** Which phone the page is on, from the user agent. Null is everything else. */
export function phonePlatform(userAgent: string, maxTouchPoints = 0): 'ios' | 'android' | null {
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios'
  // iPadOS reports itself as a Mac; the touch screen gives it away.
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return 'ios'
  if (/Android/.test(userAgent)) return 'android'
  return null
}

export function appDestination(platform: 'ios' | 'android' | null): AppDestination {
  return platform === 'ios' ? 'app_store' : platform === 'android' ? 'google_play' : 'web'
}

export function ribbitStoreLink(flow: Flow | null, destination: Exclude<AppDestination, 'web'>, surface?: ChatSurface): string {
  const campaign = `ribbit_${surface ? `${surface}_` : ''}${flow ?? 'general'}`
  return destination === 'app_store'
    ? appStoreUrl({ utm_campaign: campaign }, APPLE_PROVIDER_TOKEN, PRODUCT_PAGES.metaPaycheck)
    : playStoreUrl({ utm_source: 'ribbit_chat', utm_campaign: campaign })
}

/**
 * Where a phone's ask goes: the store, for every flow (Dec 12 2026). Desktop keeps the web app and the plan link.
 *
 * Rent (from Nov 12) and offer with the startup offer (from Nov 9) had gone to the web app on phones, which is dev3
 * (RIBBIT_APP_URL): an account made there is not on the production app, and 0 of 10 real dev3 accounts came back
 * after their first day (31% on production). An install lands on the production app. The plan does not carry over,
 * so the store's label and note apply (STORE_ASK, phoneAsk). The store got fewer taps when it was tried (Nov 4–9:
 * rent 7% vs 17% of chats that saw the ask, offer 0 of 32), with a different label then, so the destination's own
 * effect was never measured.
 */
/** `view`: how the ask looks (web's label and note, or the store's); `to`: where it goes. */
export interface AskRoute { view: 'web' | 'store'; to: AppDestination }

/**
 * Dec 14 2026: desktop takes the store's view too ("Build my full plan", the app's note), because it now goes to
 * the production web app, which does not keep the chat's plan (ribbitAppLink). The 'web' view, whose asks promise
 * "your numbers come with you", comes back with #234.
 */
export function askRoute(_flow: Flow | null, device: AppDestination): AskRoute {
  return { view: 'store', to: device }
}

/**
 * Whether this browser tapped a "Save my plan" link, so the chat can offer "Open my plan" when the person comes
 * back. The chat cannot see the app's account (another site), so the tap is the signal: kept 90 days, cleared by
 * nothing else. Wrapped in try/catch: storage can be off (private mode), and then the chat just doesn't offer it.
 */
const SAVED_KEY = 'weleap.ribbitChat.planSaved.v1'
const SAVED_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000

export function markPlanSaved(flow: Flow | null): void {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify({ t: Date.now(), flow: flow ?? 'general' }))
  } catch { /* storage off: no "Open my plan" later */ }
}

export function planSaved(): { t: number; flow: string } | null {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED_KEY) ?? 'null') as { t?: number; flow?: string } | null
    return v?.t && Date.now() - v.t < SAVED_MAX_AGE_MS ? { t: v.t, flow: v.flow ?? 'general' } : null
  } catch {
    return null
  }
}

/** "Open my plan": the app with no plan in the link, so it opens the account's own (Home shows the saved plan
 *  until a bank is connected; signed out, the app's sign-in). Attribution rides along as on every CTA. */
export function ribbitOpenPlanLink(): string {
  // Production since Dec 14, where accounts made from the chat now are (ribbitAppLink).
  return appLinkAt(APP_BASE_URL, '/react/')
}
