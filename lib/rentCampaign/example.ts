/**
 * The move in the creative, worked out.
 *
 * The ad runs: "$70,000 in New York. The listing site says you can afford
 * $1,750/mo. On take-home it's $1,300 to $1,600. And you need about $4,000
 * before you get keys."
 *
 * That middle figure is stale: it was written on 18 September, before NYC
 * city tax was priced. The page now says $1,250 to $1,550 (pinned in
 * example.test.ts), and the creative is being re-rendered to match.
 *
 * Every figure is produced by the same functions that answer a real move —
 * calculateRentRange and calculateUpfrontCash — so the example cannot drift
 * away from what the calculator says. If a test in example.test.ts fails, the
 * AD needs rewriting, not the expectation.
 *
 * New York on purpose. The argument this page makes is that the listing sites'
 * 30%-of-gross rule allows more rent than take-home can carry, and the size of
 * that gap is mostly state income tax. New York is where it is widest among
 * the six presets: $150 a month clear at the TOP of the band, against $50 in
 * Austin, where Texas charges no income tax at all and take-home is 83% of
 * gross. The claim holds everywhere and it is worth making where it is
 * strongest — and r/nyc and r/AskNYC are where the question gets asked.
 */

import { estimateTaxAnnual } from '@/lib/allocator/takeHome'
import { STANDARD_DEDUCTION_2026_SINGLE } from '@/lib/firstPaycheck/constants'
import { localTaxAnnual } from '@/lib/localTax'
import { measuredNetAnnualNY } from '@/lib/rentSalaryTable'
import {
  calculateRentRange,
  calculateUpfrontCash,
  listingSiteRentMonthly,
} from '@/lib/rent'

/** The move the creative describes. */
export const EXAMPLE_MOVE = {
  salary: 70_000,
  city: 'NYC',
  stateCode: 'NY',
} as const

/**
 * Take-home as the page paints it first.
 *
 * The hero renders immediately and swaps in /api/tax when it answers, because
 * a page sold on a number cannot open on a spinner. For New York salaries the
 * rent table has measured, that first paint is the measured net rather than
 * the local estimate, which understated New York state tax and showed $1,225
 * for half a second before the API settled on $1,250.
 */
const takeHomeAnnual =
  (measuredNetAnnualNY(EXAMPLE_MOVE.salary) ??
    EXAMPLE_MOVE.salary - estimateTaxAnnual(EXAMPLE_MOVE.salary, 0, 0, EXAMPLE_MOVE.stateCode)) -
  // New York City's own income tax. Nothing upstream prices it — /api/tax
  // takes a state — and on this salary it is $190 a month, which moves the
  // band the ad quotes by a whole rounding step in both directions.
  localTaxAnnual(EXAMPLE_MOVE.city, EXAMPLE_MOVE.salary - STANDARD_DEDUCTION_2026_SINGLE)
const takeHomeMonthly = takeHomeAnnual / 12

const rent = calculateRentRange(takeHomeMonthly, 0)
const upfront = calculateUpfrontCash(rent, takeHomeMonthly)

/** What the first paint shows, before the tax API answers. */
export const RENT_EXAMPLE = {
  salary: EXAMPLE_MOVE.salary,
  city: EXAMPLE_MOVE.city,
  takeHomeMonthly,
  /** What the listing sites allow, on gross. The number the ad argues with. */
  listingSite: listingSiteRentMonthly(EXAMPLE_MOVE.salary),
  rentLow: rent.low,
  rentHigh: rent.high,
  upfrontLow: upfront.low,
  upfrontHigh: upfront.high,
} as const

/**
 * What the page settles on once /api/tax answers, and therefore what the ad
 * must quote.
 *
 * Read from the measured New York nets in lib/rentSalaryTable.ts, the same
 * figure the rent page's subhead, FAQ and table quote, so the campaign and
 * the page cannot disagree. Measured 5 December 2026: net $55,329, which puts
 * the band at $1,250 to $1,550. The Sep 18 measurement here was $55,276 and
 * $1,225; API Ninjas moved, and the creative written before NYC city tax was
 * priced ("$1,300 to $1,600") is older than both.
 *
 * The campaign hero now paints this same figure first (see
 * RentCampaignHero), so there is no settling step a visitor can see.
 */
const SETTLED_NET_ANNUAL = measuredNetAnnualNY(EXAMPLE_MOVE.salary)!
const settledMonthly =
  (SETTLED_NET_ANNUAL -
    localTaxAnnual(EXAMPLE_MOVE.city, EXAMPLE_MOVE.salary - STANDARD_DEDUCTION_2026_SINGLE)) /
  12
const settledRent = calculateRentRange(settledMonthly, 0)
const settledUpfront = calculateUpfrontCash(settledRent, settledMonthly)

export const RENT_EXAMPLE_SETTLED = {
  takeHomeMonthly: settledMonthly,
  rentLow: settledRent.low,
  rentHigh: settledRent.high,
  upfrontLow: settledUpfront.low,
} as const
