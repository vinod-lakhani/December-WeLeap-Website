/**
 * What each calculator assumes, and where its numbers come from.
 *
 * Rendered by /methodology, one section per tool, anchored at the tool's
 * `slug` so each page's "How we calculate this" link lands on its own part.
 *
 * Two rules keep this honest:
 *
 *  1. A source is listed only if the code reads it. A tool built on our own
 *     rules says so instead of borrowing an authority it never used. The
 *     credit card minimum payment, for one, is a common issuer formula, not a
 *     figure from the CFPB, so the CFPB is not cited.
 *  2. Every number comes from the constant the calculator itself uses. When a
 *     limit or rate is refreshed for a new tax year, this page moves with it.
 *
 * The preset-city rent ranges in lib/hudRents.ts are named after HUD but are
 * our own estimates, not HUD Fair Market Rents. They are described as ours.
 */

import {
  FEDERAL_BRACKETS_2026_SINGLE,
  FICA_MEDICARE,
  FICA_SOCIAL_SECURITY,
  ROTH_BREAKEVEN_RATE,
  SS_WAGE_BASE_2026,
  STANDARD_DEDUCTION_2026_SINGLE,
  TAX_YEAR_FIRST_PAYCHECK,
  TYPICAL_ENROLLMENT_WINDOW_DAYS,
} from '@/lib/firstPaycheck/constants'
import {
  DEBT_ALLOC_PCT,
  EF_ALLOC_PCT,
  EF_TARGET_MONTHS,
  HSA_LIMIT_FAMILY,
  HSA_LIMIT_SINGLE,
  IRA_LIMIT,
  K401_EMPLOYEE_CAP,
  RETIREMENT_TARGET_PCT_OF_GROSS,
} from '@/lib/allocator/constants'
import { MARKET_PTO_DAYS, WORKING_DAYS } from '@/lib/offer/calculate'
import { OVERTIME_MULTIPLIER, SUPPLEMENTAL_FEDERAL_RATE } from '@/lib/internship/calculation'
import { HIGH_APR_THRESHOLD, STANDARD_TERM_MONTHS } from '@/lib/studentLoan/calculation'
import { UPFRONT } from '@/lib/rent'
import {
  CAREER_START_AGE,
  RATE_CREDIT_CLAMP_YEARS,
  REAL_RETURN as MONEY_AGE_REAL_RETURN,
  REAL_WAGE_GROWTH_BANDS,
  REFERENCE_SAVINGS_RATE,
} from '@/lib/moneyAge/constants'
import { REAL_RETURN_DEFAULT } from '@/lib/leapImpact/constants'
import { formatCurrency as usd } from '@/lib/rounding'

/**
 * The last day this page's content changed, as an ISO date. Set by hand, like
 * FreeTool.updated: the sitemap's lastmod and the page's byline read it.
 */
export const METHODOLOGY_UPDATED = '2026-12-05'

export interface MethodSource {
  label: string
  href: string
}

export interface ToolMethod {
  /** FreeTool.slug, and the section's anchor on /methodology. */
  slug: string
  assumptions: string[]
  /** Empty when the tool uses no outside data. */
  sources: MethodSource[]
}

const pct = (rate: number) => `${+(rate * 100).toFixed(2)}%`

const SOURCES = {
  apiNinjas: {
    label: 'API Ninjas Income Tax Calculator (federal, state and FICA tax by state)',
    href: 'https://api-ninjas.com/api/incometaxcalculator',
  },
  irsBrackets: {
    label: `IRS Rev. Proc. 2025-32: ${TAX_YEAR_FIRST_PAYCHECK} tax brackets and standard deduction`,
    href: 'https://www.irs.gov/irb/2025-45_IRB',
  },
  irsLimits: {
    label: `IRS Notice 2025-67: ${TAX_YEAR_FIRST_PAYCHECK} 401(k) and IRA limits`,
    href: 'https://www.irs.gov/pub/irs-drop/n-25-67.pdf',
  },
  irsHsa: {
    label: `IRS Rev. Proc. 2025-19: ${TAX_YEAR_FIRST_PAYCHECK} HSA limits`,
    href: 'https://www.irs.gov/pub/irs-drop/rp-25-19.pdf',
  },
  irsPub15: {
    label: 'IRS Publication 15: the 22% withholding rate on supplemental wages',
    href: 'https://www.irs.gov/publications/p15',
  },
  ssaWageBase: {
    label: `Social Security Administration: ${TAX_YEAR_FIRST_PAYCHECK} wage base`,
    href: 'https://www.ssa.gov/oact/COLA/cbb.html',
  },
  nycTax: {
    label: 'New York State Department of Taxation and Finance: New York City resident tax rates',
    href: 'https://www.tax.ny.gov/forms/current-forms/it/it201i.htm',
  },
  zillow: {
    label: 'Zillow Observed Rent Index (ZORI): median rent by metro',
    href: 'https://www.zillow.com/research/data/',
  },
  vanguard: {
    label: 'Vanguard, How America Saves 2026: average total contribution rate',
    href: 'https://workplace.vanguard.com/content/dam/inst/iig-transformation/has/2026/pdf/HowAmericaSaves2026.pdf',
  },
  bls: {
    label: 'US Bureau of Labor Statistics: real earnings growth by age',
    href: 'https://www.bls.gov/opub/ted/2015/baby-boomer-earnings-grew-fastest-during-their-late-teens-and-early-twenties.htm',
  },
} satisfies Record<string, MethodSource>

const TOP_BRACKET = FEDERAL_BRACKETS_2026_SINGLE[FEDERAL_BRACKETS_2026_SINGLE.length - 1]!.rate

/** The tax model every calculator shares, in the words each section reuses. */
const TAX = {
  federal: `Federal income tax uses the ${TAX_YEAR_FIRST_PAYCHECK} brackets for a single filer (10% to ${pct(TOP_BRACKET)}), after the ${usd(STANDARD_DEDUCTION_2026_SINGLE)} standard deduction.`,
  fica: `Social Security is ${pct(FICA_SOCIAL_SECURITY)} of wages up to ${usd(SS_WAGE_BASE_2026)}. Medicare is ${pct(FICA_MEDICARE)} of all wages.`,
  state: 'State tax is one effective rate per state, fitted to API Ninjas results for a single filer. With no state chosen, it uses a 4% national blend.',
  pretax: 'A 401(k) deferral lowers income tax but not Social Security or Medicare. An HSA contribution through payroll lowers both.',
  // Not "an effective 4.2%": lib/localTax.ts charges 4.2% of gross less the
  // federal standard deduction, which is about 3.25% of gross at $70,000.
  // Quoting the rate without its base reads as above the top bracket.
  nyc: 'In New York City, we add city income tax, fitted to the city’s resident brackets (3.078% to 3.876%). Between $50,000 and $100,000, it lands within about $85 a year of the exact brackets.',
  api: 'Once you pick a state, take-home comes from API Ninjas. Until it answers, or if it cannot, our own model fills in.',
}

export const TOOL_METHODS: ToolMethod[] = [
  {
    slug: 'offer',
    assumptions: [
      TAX.api,
      TAX.federal,
      TAX.fica,
      TAX.state,
      TAX.nyc,
      `The 401(k) match is the match rate times what you defer up to the match cap. Deferrals stop at the ${usd(K401_EMPLOYEE_CAP)} employee limit, so the match does too.`,
      'Bonus, equity and the ESPP discount are taxed at your effective rate on base salary.',
      `Paid time off counts only above ${MARKET_PTO_DAYS} days, the US average. Each extra day is worth your salary divided by ${WORKING_DAYS} working days.`,
      'A signing bonus counts in year one only, never in the yearly total.',
      'Rent for a city starts at Zillow’s median for that metro. You can change it.',
      'The 40-year projection grows what you save each month at 7% a year.',
    ],
    sources: [SOURCES.apiNinjas, SOURCES.irsBrackets, SOURCES.irsLimits, SOURCES.ssaWageBase, SOURCES.nycTax, SOURCES.zillow],
  },
  {
    slug: 'internship',
    assumptions: [
      `Pay is hourly (overtime at ${OVERTIME_MULTIPLIER}x), a monthly stipend or one lump sum, over the weeks of the term.`,
      'Payroll withholds as if each paycheck ran all year. We show that, and the tax you actually owe on the term’s pay alone. The gap comes back when you file.',
      `A cash housing stipend and a relocation allowance are both taxable wages. A one-off allowance is withheld at the ${pct(SUPPLEMENTAL_FEDERAL_RATE)} federal supplemental rate.`,
      TAX.federal,
      TAX.fica,
      TAX.state,
      `A 401(k) deferral, when the internship offers one, lowers income tax but not Social Security or Medicare, up to the ${usd(K401_EMPLOYEE_CAP)} limit.`,
      'This tool uses our own tax model only. It does not call API Ninjas.',
    ],
    sources: [SOURCES.irsBrackets, SOURCES.irsPub15, SOURCES.irsLimits, SOURCES.ssaWageBase],
  },
  {
    slug: 'first_paycheck',
    assumptions: [
      'Every amount is per paycheck, the unit your payroll portal asks for.',
      `Put in enough to get the full employer match, and never more than the ${usd(K401_EMPLOYEE_CAP)} employee limit.`,
      `Roth or pre-tax is a rule of thumb: below the ${pct(ROTH_BREAKEVEN_RATE)} bracket, Roth; at ${pct(ROTH_BREAKEVEN_RATE)} or above, pre-tax.`,
      `HSA limits are ${usd(HSA_LIMIT_SINGLE)} for self-only coverage and ${usd(HSA_LIMIT_FAMILY)} for family coverage.`,
      TAX.pretax,
      TAX.api,
      TAX.federal,
      TAX.fica,
      `The enrollment window is assumed to be ${TYPICAL_ENROLLMENT_WINDOW_DAYS} days from your start date. Plans vary, so confirm yours with HR.`,
    ],
    sources: [SOURCES.apiNinjas, SOURCES.irsBrackets, SOURCES.irsLimits, SOURCES.irsHsa, SOURCES.ssaWageBase],
  },
  {
    slug: 'first_loan_payment',
    assumptions: [
      `The payment is the federal standard plan: ${STANDARD_TERM_MONTHS / 12} years, ${STANDARD_TERM_MONTHS} equal monthly payments, standard amortization.`,
      'We show take-home before and after that payment.',
      TAX.api,
      TAX.federal,
      TAX.fica,
      'To price keeping your employer match, we assume a match of 100% up to 4% of pay. The page says so where it uses it.',
      `A loan above ${pct(HIGH_APR_THRESHOLD)} APR is flagged as worth paying down before optional saving.`,
    ],
    sources: [SOURCES.apiNinjas, SOURCES.irsBrackets, SOURCES.ssaWageBase],
  },
  {
    slug: 'allocator',
    assumptions: [
      'Take-home uses our own tax model, with your 401(k) and HSA taken out before tax.',
      TAX.federal,
      TAX.fica,
      TAX.state,
      `The retirement target is ${RETIREMENT_TARGET_PCT_OF_GROSS}% of gross pay, counting the employer match.`,
      `Nothing is routed past the legal limits: ${usd(K401_EMPLOYEE_CAP)} for a 401(k), ${usd(IRA_LIMIT)} for an IRA, and ${usd(HSA_LIMIT_SINGLE)} or ${usd(HSA_LIMIT_FAMILY)} for an HSA. Catch-up limits apply from age 50.`,
      `The emergency fund target is ${EF_TARGET_MONTHS} months of essential spending.`,
      `Of what is left after essentials, ${EF_ALLOC_PCT * 100}% goes to the emergency fund until it is full. Then ${DEBT_ALLOC_PCT * 100}% of the rest goes to high-interest debt, and the remainder splits between retirement and investing.`,
    ],
    sources: [SOURCES.irsBrackets, SOURCES.irsLimits, SOURCES.irsHsa, SOURCES.ssaWageBase],
  },
  {
    slug: 'rent',
    assumptions: [
      'Take-home comes from API Ninjas for federal, state and FICA tax. If it cannot answer, our own model fills in.',
      TAX.federal,
      TAX.fica,
      TAX.nyc,
      'Your rent range is 28% to 35% of take-home, after any monthly debt payments, rounded to $25.',
      'The listing-site comparison is 30% of gross pay, the rule most rent calculators use.',
      `Cash to move in is two months of rent (first month and deposit), plus ${UPFRONT.gapDays} days of living costs at ${UPFRONT.gapSpendRate * 100}% of take-home, plus ${usd(UPFRONT.movingSetup)} for moving and setup.`,
      'Market rent for a metro is Zillow’s median, widened into a range. For the six preset cities, the typical one-bedroom range is our own estimate.',
    ],
    sources: [SOURCES.apiNinjas, SOURCES.irsBrackets, SOURCES.ssaWageBase, SOURCES.nycTax, SOURCES.zillow],
  },
  {
    slug: 'emergency_fund',
    assumptions: [
      'The target starts at 3 months of essential expenses.',
      'It goes up for variable income (half a month to 2 months), essentials above 65% or 80% of income (1 or 1.5 months), carrying card debt (a quarter or half a month) and dependents (1 month).',
      'The result rounds to the nearest half month and stays between 2 and 6 months.',
      'The dollar target is those months times your monthly essentials.',
    ],
    sources: [],
  },
  {
    slug: 'money_age',
    assumptions: [
      `Money age compares you with a reference saver who starts work at ${CAREER_START_AGE} and reaches your income at your age.`,
      `Their pay grows each year by age band: ${REAL_WAGE_GROWTH_BANDS.map((b) => pct(b.rate)).join(', ')}, from the early twenties to after 40.`,
      `They save ${pct(REFERENCE_SAVINGS_RATE)} of pay, counting employer money, and earn ${pct(MONEY_AGE_REAL_RETURN)} a year after inflation.`,
      `Your own savings rate can move the result by up to ${RATE_CREDIT_CLAMP_YEARS} years either way.`,
    ],
    sources: [SOURCES.vanguard, SOURCES.bls],
  },
  {
    slug: 'credit_card_payoff',
    assumptions: [
      'Interest each month is the balance times the APR divided by 12.',
      'The minimum payment is the larger of $25 or 1% of the balance plus that month’s interest. Your card’s formula is on your statement and may differ.',
      'Extra payments go to the card with the highest APR first.',
      'Payments stop when every balance reaches zero, or after 50 years.',
    ],
    sources: [],
  },
  {
    slug: 'smart_purchase',
    assumptions: [
      'Pay-in-4 is four interest-free payments, two weeks apart.',
      'A monthly plan uses a standard amortized payment at the plan’s APR.',
      'Each option is checked against your monthly surplus and the cash you would have left.',
      'When the options cost about the same, we recommend paying cash.',
    ],
    sources: [],
  },
  {
    slug: 'net_worth_impact',
    assumptions: [
      `Invested money grows at ${pct(REAL_RETURN_DEFAULT)} a year after inflation, compounded monthly.`,
      'Cash is the sum of what you put in, with no growth.',
      'Paying down debt is the interest you avoid: extra principal times APR times years, halved.',
      'Results show at 1, 10 and 30 years.',
    ],
    sources: [],
  },
]

export function methodBySlug(slug: string): ToolMethod | undefined {
  return TOOL_METHODS.find((m) => m.slug === slug)
}
