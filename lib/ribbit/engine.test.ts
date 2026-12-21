import { describe, expect, it } from 'vitest'

import { localTaxAnnual } from '@/lib/localTax'
import { calculateMarketRentRange } from '@/lib/zoriClient'
import { calculateRentRange, calculateUpfrontCash } from '@/lib/rent'
import { EXAMPLE_MATCH_CAP_PCT, STANDARD_DEDUCTION_2026_SINGLE } from '@/lib/firstPaycheck/constants'
import { computeFirstPaycheck } from '@/lib/firstPaycheck/calculation'
import { HSA_RECOMMENDED_START } from '@/lib/allocator/constants'
import { computeOfferValue, MARKET_PTO_DAYS } from '@/lib/offer/calculate'
import { FOUNDER_CALL_TEXT, FOUNDER_CALL_URL, NEAR_CHIP, NEED_CHIP, NEED_QUESTION, AGE_CHIPS, AGE_QUESTION, RETIRE_ASK_TEXT, RETIRE_PAYOFF_ASK, RETIRE_FINE, readAge, yearsToRetire, CHECK_PLACE_CHIP, INTENT_NUDGE, INTENT_PAYOFF_CHIP, INTENT_SKIP_CHIP, REASON_TEXT, placeSpendingCheckNote, placeSpendingCheckText, MOVE_IN_PAYOFF_ASK, PAYOFF_NOTE, type Intent, APP_LINK_TEXT, HANDOFF_TEXT, INTENTS, PLACE_NEXT_TEXT, MOVE_PLAN_LOCKED, MOVE_PLAN_NOTE, MOVE_PLAN_TEXT, PLACE_ANOTHER_TEXT, PLACE_ASK_NOTE, PLACE_LINK_TEXT, PLACE_PROMPT_TEXT, PLACE_RENT_AGAIN_TEXT, placeTooBigText, assignRentArm, placeName, type RentArm, INVITE_TEXT, RANGE_SPENDING_CHECK_NOTE, RANGE_SPENDING_CHECK_TEXT, TAKEHOME_SPENDING_CHECK_NOTE, TAKEHOME_SPENDING_CHECK_TEXT, MONEY_BACK_FAILED_TEXT, MONEY_OFFER_TEXT, NOT_CAUGHT_TEXT, MONEY_REOFFER_TEXT, PLAN_PREVIEW_TEXT, GAP_BUTTON, SCORE_CARD_TEXT, SCORE_FINE, SCORE_OFFER_TEXT, amountHint, moveInScore, monthsToClear, parseStartDate, reply, start, START_AGAIN_TEXT, type ChatServices, type ChatState, type Flow, type Reply, type Step } from './engine'
import { ribbitPlanParams } from './appLink'
import { startupPlanData } from './payload'
import { matchPresetCity, matchState, statesNamedIn, parseDecimal, parseGrant, parseMatch, parseMoney, parseRent, readPay, redactForLog, salaryOrTakeHome, splitCityState } from './parse'

/**
 * Parity, the spec's rule: the chat takes what the pages take and gives the figures the pages give. The services
 * stand in for the same /api/tax and /api/zori routes the pages call; every expected figure below is computed
 * by the shared libraries, not written by hand, so a drift between the chat and the pages fails here.
 */
const TAX = { netIncomeAnnual: 61_000, federalTaxAnnual: 7_700, stateTaxAnnual: 0, ficaTaxAnnual: 5_738, taxSource: 'test' }
const NY_TAX = { netIncomeAnnual: 57_000, federalTaxAnnual: 7_700, stateTaxAnnual: 4_000, ficaTaxAnnual: 5_738, taxSource: 'test' }
const svc = (over: Partial<ChatServices> = {}): ChatServices => ({
  tax: async (_s, st) => (st === 'NY' ? NY_TAX : TAX),
  metros: async (st) => (st === 'OH' ? [{ label: 'Columbus, OH', value: 'Columbus, OH' }, { label: 'Cleveland, OH', value: 'Cleveland, OH' }] : []),
  medianRent: async (_st, region) => (region === 'Austin, TX' ? 1_700 : region === 'New York, NY' ? 3_400 : region === 'Columbus, OH' ? 1_400 : null),
  ask: async ({ message }) => ({ kind: 'question' as const, reply: `answer to: ${message}` }),
  ...over,
})

async function run(flow: Flow | null, replies: Array<Reply>, s: ChatServices = svc()): Promise<Step[]> {
  const steps: Step[] = [start(flow)]
  for (const r of replies) steps.push(await reply(steps[steps.length - 1].state, r, s))
  return steps
}
const said = (step: Step) => step.messages.map((m) => m.text).join(' ')
const facts = (step: Step): ChatState['facts'] => step.state.facts

describe('parse', () => {
  it('splits a typed place into city and state', () => {
    expect(splitCityState('Dallas, TX')).toEqual({ city: 'Dallas', stateCode: 'TX' })
    expect(splitCityState('charlotte nc')).toEqual({ city: 'charlotte', stateCode: 'NC' })
    expect(splitCityState('Houston Texas')).toEqual({ city: 'Houston', stateCode: 'TX' })
    expect(splitCityState('Dallas')).toEqual({ city: 'Dallas' })
    expect(splitCityState('Texas')).toEqual({ city: '' })
    expect(splitCityState('TX')).toEqual({ city: '' })
    expect(statesNamedIn('Not oregon, Virginia No roommate').map((st) => st.code)).toEqual(['OR', 'VA'])
    expect(statesNamedIn('west virginia').map((st) => st.code)).toEqual(['WV'])
    expect(statesNamedIn('or in me')).toEqual([])
    expect(splitCityState('New Mexico')).toEqual({ city: '' })
  })

  it('reads a listing\'s rent: the dollar amount, not a bed count or a link\'s digits', () => {
    expect(parseRent('2 bed 1 bath $1,200/month')).toBe(1_200)
    expect(parseRent('1450 Main St, 2 bed, $1,300/mo')).toBe(1_300)
    expect(parseRent('1.2k')).toBe(1_200)
    expect(parseRent('twelve hundred')).toBe(1_200)
    expect(parseRent('the house is 500k')).toBeNull()
    expect(parseRent('500000')).toBeNull()
    expect(parseRent('750 sq ft for 1400')).toBe(1_400)
    expect(parseRent('https://www.zillow.com/homedetails/123-Main-St-Bossier-City-LA-71111/12345_zpid/')).toBeNull()
    expect(parseRent('is that too much?')).toBeNull()
    expect(parseRent('2 bedrooms')).toBeNull()
  })

  it('reads money the way people type it', () => {
    expect(parseMoney('$62,000')).toBe(62_000)
    expect(parseMoney('around 5k')).toBe(5_000)
    expect(parseMoney('62.5k a year')).toBe(62_500)
    expect(parseMoney('5,200/mo')).toBe(5_200)
    expect(parseMoney('none')).toBeNull()
    // Dots that group thousands, as many keyboards outside the US type them; a real decimal stays one.
    expect(parseMoney('4.800')).toBe(4_800)
    expect(parseMoney('$1.250.000')).toBe(1_250_000)
    expect(parseMoney('4.8k')).toBe(4_800)
    expect(parseRent('1.450')).toBe(1_450)
    expect(parseMoney('about three hundred a month for my car')).toBe(300)
    expect(parseMoney('eighty grand')).toBe(80_000)
    expect(parseMoney('five thousand two hundred')).toBe(5_200)
    expect(parseMoney('85 grand')).toBe(85_000)
    expect(salaryOrTakeHome(62_000)).toBe('salary')
    expect(salaryOrTakeHome(5_200)).toBe('take_home')
  })

  it('reads base pay, yearly or hourly, and asks when a bare number could be either', () => {
    expect(readPay('19.50')).toEqual({ kind: 'hourly', rate: 19.5, hours: 40, annual: 40_560 })
    expect(readPay('$22/hr')).toMatchObject({ kind: 'hourly', rate: 22, annual: 45_760 })
    expect(readPay('22hr')).toMatchObject({ kind: 'hourly', rate: 22 })
    expect(readPay('18 an hour, 30 hours a week')).toEqual({ kind: 'hourly', rate: 18, hours: 30, annual: 28_080 })
    expect(readPay('30 hrs/wk at $18.25')).toMatchObject({ kind: 'hourly', rate: 18.25, hours: 30 })
    expect(readPay('twenty an hour')).toMatchObject({ kind: 'hourly', rate: 20 })
    expect(readPay('$85,000')).toEqual({ kind: 'salary', annual: 85_000 })
    expect(readPay('120k')).toEqual({ kind: 'salary', annual: 120_000 })
    expect(readPay('95')).toEqual({ kind: 'unsure', n: 95 })
    expect(readPay('95', 'salary')).toEqual({ kind: 'unsure', n: 95 })
    expect(readPay('95', 'hourly')).toMatchObject({ kind: 'hourly', rate: 95 })
    expect(readPay('60000', 'hourly')).toEqual({ kind: 'salary', annual: 60_000 })
    expect(readPay('5')).toBeNull()
    expect(readPay('not sure yet')).toBeNull()
  })

  it('matches the rent page cities and any state', () => {
    expect(matchPresetCity('austin')).toBe('Austin')
    expect(matchPresetCity('new york city')).toBe('NYC')
    expect(matchPresetCity('bay area')).toBe('SF Bay Area')
    expect(matchPresetCity('Columbus')).toBeNull()
    expect(matchState('ohio')?.code).toBe('OH')
    expect(matchState('TX')?.code).toBe('TX')
  })

  it('reads a match formula and flags a bare percentage', () => {
    expect(parseMatch('100% up to 4%')).toEqual({ rate: 100, cap: 4 })
    expect(parseMatch('dollar for dollar up to 5%')).toEqual({ rate: 100, cap: 5 })
    expect(parseMatch('4%')).toEqual({ cap: 4 })
  })

  it('keeps phone numbers and emails out of the question log', () => {
    expect(redactForLog('text me at 415 555 0199 or a@b.co')).toBe('text me at [number] or [email]')
  })
})

describe('rent flow', () => {
  // Nov 26: an iPhone visitor tapped Monthly take-home, typed "4.800" and got $4.80 an hour, $225-$275 rent.
  it('a dot that groups thousands is not cents: "4.800" a month is $4,800', async () => {
    const s = await run('rent', [{ chip: 'take_home' }, { text: '4.800' }])
    expect(facts(s[2])).toMatchObject({ takeHomeMonthly: 4_800, takeHomeFrom: 'typed' })
    expect(facts(s[2]).payBasis).toBeUndefined()
    expect(said(s[2])).toMatch(/^On \$4,800 a month take-home,/)
    expect(facts((await run('rent', [{ chip: 'salary' }, { text: '62.000' }]))[2])).toMatchObject({ salary: 62_000 })
    expect(readPay('19.50')).toMatchObject({ kind: 'hourly', rate: 19.5 })
  })

  it('an hourly rate at "salary or take-home" is pay, not a $20 take-home; a bare small number is asked about', async () => {
    let asked = 0
    const s = await run('rent', [{ text: '19.50' }], svc({ ask: async () => { asked++; return null } }))
    expect(asked).toBe(0)
    expect(facts(s[1])).toMatchObject({ payBasis: 'hourly', hourlyRate: 19.5, hoursPerWeek: 40, salary: 40_560, takeHomeFrom: 'salary' })
    expect(said(s[1])).toMatch(/^At \$19\.50 an hour, 40 hours a week, that's about \$40,560 a year, and take-home before state tax is about \$[\d,]+ a month\. Rent that fits is/)
    const tapped = await run('rent', [{ chip: 'take_home' }, { text: '$22/hr' }])
    expect(facts(tapped[2])).toMatchObject({ payBasis: 'hourly', hourlyRate: 22, salary: 45_760 })
    const bare = await run('rent', [{ text: '25' }])
    expect(said(bare[1])).toBe('Is that $25 an hour, or $25,000 a year?')
    const hour = await reply(bare[1].state, { chip: 'hourly' }, svc())
    expect(facts(hour)).toMatchObject({ payBasis: 'hourly', salary: 52_000 })
    expect(hour.state.turn).toBe('R2')
    const typedAgain = await reply(bare[1].state, { text: '$62,000' }, svc())
    expect(facts(typedAgain)).toMatchObject({ salary: 62_000, takeHomeFrom: 'salary' })
    // Unchanged: a take-home by size, a salary by size, and a take-home after Monthly take-home.
    expect(facts((await run('rent', [{ text: '4,200' }]))[1])).toMatchObject({ takeHomeMonthly: 4_200, takeHomeFrom: 'typed' })
    expect(facts((await run('rent', [{ text: '62k' }]))[1]).payBasis).toBeUndefined()
    expect(facts((await run('rent', [{ chip: 'take_home' }, { text: '150' }, { chip: 'monthly' }]))[3])).toMatchObject({ takeHomeMonthly: 150, takeHomeFrom: 'typed' })
  })

  // Dec 1: "$733.11" gave $200 to $250, and about $1,900 gave $525 to $675; "no my take home a month is 3900" then
  // went to Ribbit and the range stayed.
  describe('a paycheck-sized take-home, and a take-home typed again later (Dec 1)', () => {
    it('asks whether a small take-home is one paycheck or the month, and works the month out from the answer', async () => {
      const s = await run('rent', [{ chip: 'take_home' }, { text: '733.11' }])
      expect(said(s[2])).toBe('Is $733 one paycheck, or the whole month?')
      expect(s[2].state.turn).toBe('R1_period')
      expect(s[2].chips.map((c) => c.label)).toEqual(['The whole month', 'Every two weeks', 'Twice a month', 'Every week'])
      expect(s[2].events.map((e) => e.name)).toContain('ribbit_pay_period_asked')
      expect(facts(s[2]).range).toBeUndefined()

      const biweekly = await reply(s[2].state, { chip: 'biweekly' }, svc())
      expect(facts(biweekly)).toMatchObject({ takeHomeMonthly: 1_588, takeHomeFrom: 'typed', takeHomePer: { amount: 733, frequency: 'biweekly' } })
      expect(facts(biweekly).range).toEqual(calculateRentRange(1_588, 0))
      expect(said(biweekly)).toMatch(/^On \$1,588 a month take-home \(\$733 every two weeks\), rent that fits is/)
      expect(biweekly.state.turn).toBe('R2')
      expect(biweekly.events.find((e) => e.name === 'ribbit_pay_period_answered')?.props).toEqual({ turn: 'R1', period: 'biweekly' })
      expect(biweekly.events.map((e) => e.name)).toContain('ribbit_win_shown')

      const month = await reply(s[2].state, { chip: 'monthly' }, svc())
      expect(facts(month)).toMatchObject({ takeHomeMonthly: 733 })
      expect(facts(month).takeHomePer).toBeUndefined()
      expect(said(month)).toMatch(/^On \$733 a month take-home, rent that fits is/)

      expect(facts(await reply(s[2].state, { text: 'twice a month' }, svc()))).toMatchObject({ takeHomeMonthly: 1_466 })
      // A new amount there is a new first answer.
      const again = await reply(s[2].state, { text: '3900' }, svc())
      expect(facts(again)).toMatchObject({ takeHomeMonthly: 3_900 })
      expect(facts(again).pendingTakeHome).toBeUndefined()
    })

    it('asks with no option tapped too, and not when the period is typed or the take-home is month-sized', async () => {
      expect(said((await run('rent', [{ text: '1900' }]))[1])).toBe('Is $1,900 one paycheck, or the whole month?')
      expect(facts((await run('rent', [{ text: '1900 every two weeks' }]))[1])).toMatchObject({ takeHomeMonthly: 4_117, takeHomePer: { amount: 1_900, frequency: 'biweekly' } })
      expect(facts((await run('rent', [{ text: '2000 a month' }]))[1])).toMatchObject({ takeHomeMonthly: 2_000 })
      expect(facts((await run('rent', [{ text: '4,200' }]))[1])).toMatchObject({ takeHomeMonthly: 4_200 })
      // A salary is never asked about.
      expect(facts((await run('rent', [{ text: '62k' }]))[1]).salary).toBe(62_000)
    })

    it('arm E asks it after the reason, then shows the reason\'s next step', async () => {
      const s0 = start('rent', 'e')
      const why = await reply(s0.state, { chip: 'lease_soon' }, svc())
      const asked = await reply(why.state, { text: '1900' }, svc())
      expect(asked.state.turn).toBe('R1_period')
      const done = await reply(asked.state, { chip: 'semimonthly' }, svc())
      expect(facts(done)).toMatchObject({ takeHomeMonthly: 3_800, intent: 'lease_soon' })
      expect(done.events.map((e) => e.name)).toContain('ribbit_intent_next_shown')
    })

    it('a take-home or salary typed after the range works the range out again, without Ribbit', async () => {
      let asked = 0
      const quiet = svc({ ask: async () => { asked++; return { kind: 'question' as const, reply: 'general answer' } } })
      const s = await run('rent', [{ text: '1900' }, { chip: 'monthly' }, { text: 'no my take home a month is 3900' }], quiet)
      expect(asked).toBe(0)
      expect(facts(s[3])).toMatchObject({ takeHomeMonthly: 3_900 })
      expect(facts(s[3]).range).toEqual(calculateRentRange(3_900, 0))
      expect(said(s[3])).toMatch(/^On \$3,900 a month take-home, rent that fits is/)
      expect(s[3].events[0]).toEqual({ name: 'ribbit_turn', props: { turn: 'R2', reply_kind: 'typed' } })
      expect(s[3].events[1]).toEqual({ name: 'ribbit_income_corrected', props: { turn: 'R2' } })
      // No second app button or reason row: just the range and the city.
      expect(s[3].messages.map((m) => m.text).slice(1)).toEqual(['Which city?'])
      expect(s[3].events.map((e) => e.name)).not.toContain('ribbit_app_ask_shown')
      expect(s[3].events.map((e) => e.name)).not.toContain('ribbit_intent_shown')
      expect(s[3].chips.map((c) => c.value)).toContain('Austin')

      // After the city too, and a salary.
      const later = await run('rent', [{ text: '1900' }, { chip: 'monthly' }, { chip: 'Austin' }, { text: 'actually my salary is 72k' }], quiet)
      expect(facts(later[4])).toMatchObject({ salary: 72_000, takeHomeFrom: 'salary' })
      expect(later[4].state.turn).toBe('R2')
      expect(asked).toBe(0)

      // A rent or a question with a number is not pay: it is checked against the range (Dec 20).
      const q = await run('rent', [{ text: '4200' }, { text: 'is 1800 too much for rent?' }], quiet)
      expect(asked).toBe(0)
      expect(facts(q[2]).takeHomeMonthly).toBe(4_200)
      expect(q[2].state.turn).toBe('R2b_more')
    })

    it('an amount alone at the city question asks salary or take-home, without Ribbit', async () => {
      let asked = 0
      const quiet = svc({ ask: async () => { asked++; return { kind: 'question' as const, reply: 'general answer' } } })
      // Dec 2, Kansas City: "99,590.4" typed at "Which city?" went to Ribbit and they started over.
      const base = [{ text: '4200' }, { text: '99,590.4' }]
      const s = await run('rent', base, quiet)
      expect(asked).toBe(0)
      expect(said(s[2])).toBe('Is $99,590 your yearly salary, or your monthly take-home?')
      expect(s[2].chips.map((c) => c.value)).toEqual(['salary', 'take_home', 'neither'])
      expect(s[2].events.map((e) => e.name)).toContain('ribbit_city_amount_asked')
      expect(facts(s[2]).takeHomeMonthly).toBe(4_200)

      // Salary: the range again from it, then the city.
      const salary = await run('rent', [...base, { chip: 'salary' }], quiet)
      expect(facts(salary[3])).toMatchObject({ salary: 99_590, takeHomeFrom: 'salary', pendingAmount: undefined })
      expect(salary[3].state.turn).toBe('R2')
      expect(salary[3].messages.map((m) => m.text).slice(1)).toEqual(['Which city?'])
      expect(salary[3].events.map((e) => e.name)).toContain('ribbit_income_corrected')

      // A small amount leads with take-home, and a paycheck-sized take-home asks paycheck or month.
      const small = await run('rent', [{ text: '4200' }, { text: '$1,900' }], quiet)
      expect(small[2].chips.map((c) => c.value)).toEqual(['take_home', 'salary', 'neither'])
      const period = await run('rent', [{ text: '4200' }, { text: '$1,900' }, { chip: 'take_home' }], quiet)
      expect(said(period[3])).toBe('Is $1,900 one paycheck, or the whole month?')
      const typed = await run('rent', [{ text: '4200' }, { text: '5,100' }, { text: 'monthly take home' }], quiet)
      expect(facts(typed[3])).toMatchObject({ takeHomeMonthly: 5_100 })

      // Neither: the city again. A city typed instead still works.
      const neither = await run('rent', [...base, { chip: 'neither' }], quiet)
      expect(neither[3].state.turn).toBe('R2')
      expect(said(neither[3])).toBe('Got it. Which city?')
      expect(facts(neither[3])).toMatchObject({ takeHomeMonthly: 4_200, pendingAmount: undefined })
      const city = await run('rent', [...base, { chip: 'Austin' }], quiet)
      expect(facts(city[3]).presetCity).toBe('Austin')
      expect(asked).toBe(0)
    })
  })

  it('the purpose question says where the money comes from, and typed answers land on the right option', async () => {
    const base = [{ text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { chip: 'none' }, { chip: 'pick' }, { chip: 'low' }, { chip: 'next_month' }]
    const s = await run('rent', base)
    const f = facts(s[7])
    const saving = f.range!.high - f.pick!
    expect(said(s[7])).toContain(`Signing at $${f.pick!.toLocaleString('en-US')} instead of $${f.range!.high.toLocaleString('en-US')} leaves $${saving.toLocaleString('en-US')} a month. Where should that`)
    expect(s[7].chips.map((c) => c.label)).toEqual(['Rebuild my savings after the move', 'Paying down a card', 'Saving for later', 'How the upfront is worked out'])
    expect(facts((await run('rent', [...base, { text: 'saving for later' }]))[8]).purpose).toBe('future')
    expect(facts((await run('rent', [...base, { text: 'the move-in money' }]))[8]).purpose).toBe('cushion')
    const math = (await run('rent', [...base, { chip: 'upfront_math' }]))[8]
    expect(said(math)).toContain('Where should that')
  })

  it('a preset city: range, market rents and upfront from the shared libraries, debt included', async () => {
    const s = await run('rent', [
      { text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { chip: 'yes' }, { text: '300' }, { chip: 'pick' }, { chip: 'low' }, { chip: 'next_month' }, { chip: 'cushion' },
    ])
    // After the city: take-home from /api/tax, less Austin's local tax (none), as the rent page computes it.
    const takeHome = (TAX.netIncomeAnnual - localTaxAnnual('Austin', 80_000 - STANDARD_DEDUCTION_2026_SINGLE)) / 12
    const market = calculateMarketRentRange(1_700)
    const range = calculateRentRange(takeHome, 300)
    expect(said(s[2])).toContain(`$${Math.round(market.marketLow).toLocaleString('en-US')}`)
    expect(facts(s[5]).range).toEqual(range)
    expect(facts(s[7]).pick).toBe(range.low)
    const up = calculateUpfrontCash(range, takeHome)
    expect(said(s[8])).toContain(`$${up.low.toLocaleString('en-US')} to $${up.high.toLocaleString('en-US')}`)
    // Cushion: half the freed amount after each of two paychecks, toward the top of the upfront range.
    expect(said(s[9])).toContain(`$${Math.round((range.high - range.low) / 2).toLocaleString('en-US')} the day after each paycheck`)
    expect(said(s[9])).toContain(`until you're back to $${up.high.toLocaleString('en-US')}, what the move takes out`)
  })

  it('labels each headline, and shows the market range against the range that fits', async () => {
    const s = await run('rent', [{ text: '80000' }, { chip: 'NYC' }])
    const fits = s[1].messages.find((m) => m.figure)!
    expect(fits.figureLabel).toBe('Rent that fits')
    const market = s[2].messages.find((m) => m.figure)!
    expect(market.figureLabel).toBe('New York rentals')
    expect(market.compare?.label).toBe('Rent that fits')
    expect(market.figure).toMatch(/^\$[\d,]+–\$[\d,]+\/mo$/)
    expect(market.compare?.value).toMatch(/^\$[\d,]+–\$[\d,]+\/mo$/)
  })

  it('a typed city anywhere in the rent data is read as the place; a name in two states gets "Which one?"', async () => {
    const metros = { 'Dallas|': [{ label: 'Dallas, TX', value: 'Dallas, TX', stateCode: 'TX' }], 'Dallas|TX': [{ label: 'Dallas, TX', value: 'Dallas, TX', stateCode: 'TX' }],
      'Portland|': [{ label: 'Portland, ME', value: 'Portland, ME', stateCode: 'ME' }, { label: 'Portland, OR', value: 'Portland, OR', stateCode: 'OR' }] } as Record<string, { label: string; value: string; stateCode: string }[]>
    const s2 = svc({ findMetros: async (city, st) => metros[`${city}|${st ?? ''}`] ?? [] })
    for (const typed of ['Dallas', 'Dallas, TX']) {
      const s = await run('rent', [{ text: '80000' }, { text: typed }], s2)
      expect(facts(s[2]).region).toEqual({ stateName: 'TX', regionName: 'Dallas, TX' })
      expect(facts(s[2]).stateCode).toBe('TX')
      expect(s[2].state.turn).not.toBe('R2')
    }
    const p = await run('rent', [{ text: '80000' }, { text: 'Portland' }, { chip: 'Portland, OR' }], s2)
    expect(p[2].chips.map((c) => c.value)).toEqual(['Portland, ME', 'Portland, OR', 'somewhere_else'].map((v) => (v === 'somewhere_else' ? p[2].chips[2].value : v)))
    expect(facts(p[3]).region).toEqual({ stateName: 'OR', regionName: 'Portland, OR' })
  })

  it('a match on part of the name is offered, not taken: "Newport News" is not Newport, OR (Dec 5)', async () => {
    const newport = { label: 'Newport, OR', value: 'Newport, OR', stateCode: 'OR', loose: true }
    const s2 = svc({
      findMetros: async (city, st) => (city === 'Newport News' && (!st || st === 'OR') ? [newport] : []),
      metros: async (st) => (st === 'VA' ? [{ label: 'Virginia Beach, VA', value: 'Virginia Beach, VA' }, { label: 'Richmond, VA', value: 'Richmond, VA' }] : []),
    })
    const s = await run('rent', [{ text: '75000' }, { text: 'Newport News' }], s2)
    expect(said(s[2])).toBe('Did you mean Newport, OR?')
    expect(s[2].chips.map((c) => c.label)).toEqual(['Newport, OR', 'Somewhere else'])
    expect(facts(s[2]).region).toBeUndefined()
    // Somewhere else, then the state: that state's areas, with the town named.
    const other = await run('rent', [{ text: '75000' }, { text: 'Newport News' }, { chip: s[2].chips[1].value }, { text: 'Virginia' }], s2)
    expect(said(other[3])).toBe('Which state?')
    expect(said(other[4])).toMatch(/^I don't have rent prices for Newport News\./)
    expect(other[4].chips.map((c) => c.value)).toContain('Virginia Beach, VA')
    // A typed yes takes the offered one.
    const yes = await run('rent', [{ text: '75000' }, { text: 'Newport News' }, { text: 'yes' }], s2)
    expect(facts(yes[3]).region).toEqual({ stateName: 'OR', regionName: 'Newport, OR' })
  })

  it('a state named as a correction after the place is set goes back to that state\'s areas, not to Ribbit (Dec 5)', async () => {
    const s2 = svc({ findMetros: async (city) => (city === 'Dallas' ? [{ label: 'Dallas, TX', value: 'Dallas, TX', stateCode: 'TX' }] : []) })
    const s = await run('rent', [{ text: '80000' }, { text: 'Dallas' }], s2)
    expect(facts(s[2]).stateCode).toBe('TX')
    const after = s[2].state.turn
    const fixed = await reply(s[2].state, { text: 'Not Texas, Ohio' }, s2)
    expect(fixed.state.turn).toBe('R2_metro')
    expect(said(fixed)).toBe('Which area of Ohio?')
    expect(fixed.chips.map((c) => c.value)).toEqual(expect.arrayContaining(['Columbus, OH', 'Cleveland, OH']))
    expect(fixed.events).toContainEqual({ name: 'ribbit_place_corrected', props: { turn: after, state: 'OH' } })
    // A question that names a state, or the same state, is not a correction.
    for (const t of ['Is rent cheaper in Ohio?', 'no, Texas is right']) {
      const q = await reply(s[2].state, { text: t }, s2)
      expect(q.events.some((e) => e.name === 'ribbit_place_corrected')).toBe(false)
    }
  })

  it('another city asked about once the place is set is that city, not Ribbit; other words still go to Ribbit (Dec 8)', async () => {
    const metros: Record<string, { label: string; value: string; stateCode: string }[]> = {
      dallas: [{ label: 'Dallas, TX', value: 'Dallas, TX', stateCode: 'TX' }],
      tampa: [{ label: 'Tampa, FL', value: 'Tampa, FL', stateCode: 'FL' }],
    }
    const s2 = svc({ findMetros: async (city) => metros[city.toLowerCase()] ?? [] })
    const s = await run('rent', [{ text: '80000' }, { text: 'Dallas' }], s2)
    const at = s[2].state.turn
    for (const t of ['what about Tampa', 'rental range in tampa, florida?', 'tampa']) {
      const moved = await reply(s[2].state, { text: t }, s2)
      expect(facts(moved).region?.regionName).toBe('Tampa, FL')
      expect(moved.events).toContainEqual({ name: 'ribbit_place_corrected', props: { turn: at, via: 'asked' } })
    }
    for (const t of ['what about utilities?', 'Nope', 'Not sure yet']) {
      const kept = await reply(s[2].state, { text: t }, s2)
      expect(kept.events.some((e) => e.name === 'ribbit_place_corrected')).toBe(false)
    }
  })

  it('a rent typed at a question that is not asking for one is checked against the range, never taken as debt (Nov 23, Nov 29)', async () => {
    // Dallas rents above the range, so the city answer asks "Roommate?"; then the debt question.
    const s2 = svc({
      findMetros: async (city) => (city === 'Dallas' ? [{ label: 'Dallas, TX', value: 'Dallas, TX', stateCode: 'TX' }] : []),
      medianRent: async () => 3_400,
    })
    const city = await run('rent', [{ text: '80000' }, { text: 'Dallas' }], s2)
    expect(city[2].state.turn).toBe('R3_roommate')
    const atDebt = await reply(city[2].state, { chip: 'no' }, s2)
    expect(atDebt.state.turn).toBe('R3_debt')
    for (const [at, t] of [[city[2], "I'm paying 1250"], [atDebt, 'my rent would be 1250']] as const) {
      const checked = await reply(at.state, { text: t }, s2)
      expect(checked.state.turn).toBe('R2b_more')
      expect(facts(checked).debtMonthly).toBeUndefined()
      expect(checked.events.find((e) => e.name === 'ribbit_place_checked')?.props).toMatchObject({ rent: 1_250, source: 'typed' })
    }
    // At "Which city?" too, and the range is the one they were given.
    const first = await run('rent', [{ text: '80000' }, { text: 'what about 1900 rent?' }], s2)
    expect(first[2].state.turn).toBe('R2b_more')
    expect(facts(first[2]).range).toEqual(facts(first[1]).range)
    // Paying at the debt question is the debt.
    const debt = await run('rent', [{ text: '80000' }, { text: 'Dallas' }, { chip: 'no' }, { text: "I'm paying 300 on my car" }], s2)
    const last = debt[debt.length - 1]
    expect(facts(last).debtMonthly).toBe(300)
  })

  describe('the visitor\'s own metro first at "Which city?" (Dec 21)', () => {
    const denver = { label: 'Denver, CO', value: 'Denver, CO', stateCode: 'CO' }
    const fromNear = async (near: typeof denver | undefined, replies: Reply[], s: ChatServices = svc()) => {
      const steps: Step[] = [start('rent', undefined, near)]
      for (const r of replies) steps.push(await reply(steps[steps.length - 1].state, r, s))
      return steps
    }
    const ev = (step: Step, name: string) => step.events.filter((e) => e.name === name)

    it('puts their metro first, and one tap is the answer: no typing, no "Which one?"', async () => {
      const s = await fromNear(denver, [{ text: '80000' }])
      expect(s[1].state.turn).toBe('R2')
      expect(s[1].chips[0]).toEqual({ label: 'Denver, CO', value: `${NEAR_CHIP}Denver, CO` })
      // The presets follow, unchanged.
      const plain = await fromNear(undefined, [{ text: '80000' }])
      expect(s[1].chips.slice(1)).toEqual(plain[1].chips)
      expect(ev(s[1], 'ribbit_near_city_shown')).toEqual([{ name: 'ribbit_near_city_shown', props: { turn: 'R2', preset: false } }])
      const tapped = await reply(s[1].state, { chip: s[1].chips[0].value }, svc())
      expect(facts(tapped)).toMatchObject({ place: 'Denver', stateCode: 'CO', region: { regionName: 'Denver, CO' } })
      expect(tapped.state.turn).not.toMatch(/^R2/)
      expect(ev(tapped, 'ribbit_near_city_picked')).toEqual([{ name: 'ribbit_near_city_picked', props: { turn: 'R2' } }])
    })

    it('a metro that is a preset moves the preset first (keeping its city tax), with no second chip', async () => {
      const austin = { label: 'Austin, TX', value: 'Austin, TX', stateCode: 'TX' }
      const s = await fromNear(austin, [{ text: '80000' }])
      expect(s[1].chips.filter((c) => /Austin/.test(c.label))).toEqual([{ label: 'Austin', value: 'Austin' }])
      expect(s[1].chips[0].value).toBe('Austin')
      expect(ev(s[1], 'ribbit_near_city_shown')[0].props).toEqual({ turn: 'R2', preset: true })
      const tapped = await reply(s[1].state, { chip: 'Austin' }, svc())
      expect(facts(tapped).presetCity).toBe('Austin')
      expect(ev(tapped, 'ribbit_near_city_picked')).toHaveLength(1)
      // Another preset is no pick of theirs.
      const nyc = await reply(s[1].state, { chip: 'NYC' }, svc())
      expect(ev(nyc, 'ribbit_near_city_picked')).toHaveLength(0)
    })

    it('without a guess the chips are as before; other flows ignore it; a second city is not offered their own again', async () => {
      const plain = await fromNear(undefined, [{ text: '80000' }])
      expect(plain[1].chips[0].value).toBe('Austin')
      expect(ev(plain[1], 'ribbit_near_city_shown')).toHaveLength(0)
      expect(start('offer', undefined, denver).state.facts.near).toBeUndefined()
      const s = await fromNear(denver, [{ text: '80000' }, { chip: `${NEAR_CHIP}Denver, CO` }])
      const compare = await reply(s[2].state, { chip: `${NEED_CHIP}compare` }, svc())
      expect(said(compare)).toContain('Which city should I put next to Denver?')
      expect(compare.chips.some((c) => c.value.startsWith(NEAR_CHIP))).toBe(false)
    })
  })

  describe('"What do you want to work out?" under the city answer (Dec 20)', () => {
    // Austin rents above an $80k range (Austin 1,700 median → market above), so all four options show.
    const city = () => run('rent', [{ text: '80000' }, { chip: 'Austin' }])
    const row = (step: Step) => step.messages.find((m) => m.needs)
    const ev = (step: Step, name: string) => step.events.filter((e) => e.name === name)

    it('shows once, on the city answer, with "too high" only when the city runs above the range', async () => {
      const s = await city()
      expect(NEED_QUESTION).toBe('What do you want to work out?')
      expect(row(s[2])?.needs).toEqual(['place', 'too_high', 'compare', 'left'])
      expect(ev(s[2], 'ribbit_need_shown')).toEqual([{ name: 'ribbit_need_shown', props: { turn: 'R3', options: 'place,too_high,compare,left' } }])
      // The open question and its chips are unchanged.
      expect(s[2].state.turn).toBe('R3_roommate')
      expect(s[2].chips.map((c) => c.value)).toEqual(['yes', 'no', 'not_sure'])
      // A city in reach: no "too high".
      const cheap = await run('rent', [{ text: '80000' }, { chip: 'Austin' }], svc({ medianRent: async () => 1_000 }))
      expect(row(cheap[2])?.needs).toEqual(['place', 'compare', 'left'])
      // No market data: the row still shows, without "too high".
      const none = await run('rent', [{ text: '80000' }, { chip: 'Austin' }], svc({ medianRent: async () => null }))
      expect(row(none[2])?.needs ?? row(none[2])).toBeTruthy()
    })

    it('"What\'s left after rent": the month at the middle of the range, then the founder call; the question stays open', async () => {
      const s = await city()
      const f = facts(s[2])
      const left = await reply(s[2].state, { chip: `${NEED_CHIP}left` }, svc())
      const take = Math.round(f.takeHomeMonthly!)
      const mid = Math.round((f.range!.low + f.range!.high) / 2 / 50) * 50
      expect(left.messages[0].planCard?.known).toEqual([
        { label: 'Take-home', value: `$${take.toLocaleString('en-US')}` },
        { label: 'Rent', value: `$${mid.toLocaleString('en-US')}` },
        { label: 'Left for everything else', value: `$${(take - mid).toLocaleString('en-US')}` },
      ])
      expect(left.messages[1]).toMatchObject({ text: FOUNDER_CALL_TEXT, call: { href: FOUNDER_CALL_URL } })
      // The open question again, last, so its chips sit under it.
      expect(left.messages[2].text).toBe('Roommate?')
      expect(left.state.ui?.ask).toBe('Roommate?')
      expect(left.state.turn).toBe('R3_roommate')
      expect(left.chips.map((c) => c.value)).toEqual(['yes', 'no', 'not_sure'])
      expect(ev(left, 'ribbit_need_answered')[0].props).toEqual({ need: 'left', turn: 'R3_roommate' })
      expect(ev(left, 'ribbit_founder_call_shown')[0].props).toEqual({ turn: 'R3_roommate', need: 'left' })
      // Roommate still answers, and no second ask comes later.
      const next = await reply(left.state, { chip: 'no' }, svc())
      expect(next.state.turn).toBe('R3_debt')
      expect(next.messages.some((m) => m.call)).toBe(false)
      // A second pick does nothing new.
      const again = await reply(left.state, { chip: `${NEED_CHIP}too_high` }, svc())
      expect(ev(again, 'ribbit_need_answered')).toEqual([])
    })

    it('"Options if it\'s too high": a roommate\'s reach and one area over', async () => {
      const s = await city()
      const high = facts(s[2]).range!.high
      const opts = await reply(s[2].state, { chip: `${NEED_CHIP}too_high` }, svc())
      expect(opts.messages[0].math?.map((r) => r.label)).toEqual(['Share with a roommate', 'Look one area over'])
      expect(opts.messages[0].math?.[0].value).toBe(`a place up to $${(high * 2).toLocaleString('en-US')}`)
      expect(opts.messages[1].call).toBeDefined()
      // A typed town afterwards is checked as a place (placeAsked), so the option works.
      expect(opts.state.turn).toBe('R3_roommate')
    })

    it('"Check a place": the rent question, then the card with the founder call before "another one?"', async () => {
      const s = await city()
      const asked = await reply(s[2].state, { chip: `${NEED_CHIP}place` }, svc())
      expect(said(asked)).toBe("What's the monthly rent?")
      const checked = await reply(asked.state, { text: '$1,600 in Mueller' }, svc())
      expect(checked.state.turn).toBe('R2b_more')
      expect(checked.messages.map((m) => Boolean(m.call))).toEqual([false, true, false])
      expect(checked.events.find((e) => e.name === 'ribbit_place_checked')?.props).toMatchObject({ source: 'need', rent: 1_600 })
    })

    it('"Compare another city": a second city, its line naming the first city\'s rents, then the founder call', async () => {
      const s = await city()
      const ask = await reply(s[2].state, { chip: `${NEED_CHIP}compare` }, svc())
      expect(said(ask)).toBe('Which city should I put next to Austin?')
      expect(ask.state.turn).toBe('R2')
      const second = await reply(ask.state, { chip: 'NYC' }, svc())
      const prev = facts(s[2]).market!
      expect(said(second)).toContain(`In Austin they run $${prev.low.toLocaleString('en-US')} to $${prev.high.toLocaleString('en-US')}.`)
      expect(second.messages.some((m) => m.call)).toBe(true)
      expect(second.messages[second.messages.length - 1].text).toMatch(/\?$/)
      expect(row(second)).toBeUndefined()
    })
  })

  it('"0" or "none" after tapping Yes to debt is no debt, not a question for Ribbit (Nov 29)', async () => {
    for (const t of ['0', 'none', '$0']) {
      let asked = 0
      const s = await run('rent', [{ text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { chip: 'yes' }, { text: t }], svc({ ask: async () => { asked++; return null } }))
      expect(facts(s[5]).debtMonthly).toBe(0)
      expect(s[5].state.turn).toBe('R3_score')
      expect(asked).toBe(0)
    }
  })

  it('a town the rent data has no metro for: its state, then the closest area or the range on its own; a second miss carries on', async () => {
    const town = svc({
      metros: async (st) => (st === 'TX' ? [{ label: 'Kerrville, TX', value: 'Kerrville, TX' }, { label: 'San Antonio, TX', value: 'San Antonio, TX' }] : []),
      findMetros: async (city, st) => (city.toLowerCase() === 'san antonio' && (!st || st === 'TX') ? [{ label: 'San Antonio, TX', value: 'San Antonio, TX', stateCode: 'TX' }] : []),
    })
    const s = await run('rent', [{ text: '80000' }, { text: 'la vernia' }, { text: 'TX' }], town)
    expect(s[2].messages.map((m) => m.text)).toEqual(['Which state is La Vernia in?'])
    expect(s[3].messages[0].text).toMatch(/^I don't have rent prices for La Vernia\./)
    // The biggest metros first, then the way out.
    expect(s[3].chips.map((c) => c.label)).toEqual(['San Antonio, TX', 'Kerrville, TX', 'Use my range on its own'])
    // Typing the nearest city picks it.
    const typed = await run('rent', [{ text: '80000' }, { text: 'la vernia' }, { text: 'TX' }, { text: 'San Antonio' }], town)
    expect(facts(typed[4]).region).toEqual({ stateName: 'TX', regionName: 'San Antonio, TX' })
    // Two misses: on with the range, named after the town.
    const two = await run('rent', [{ text: '80000' }, { text: 'la vernia' }, { text: 'TX' }, { text: 'Floresville' }, { text: 'Poth' }], town)
    expect(two[4].messages.map((m) => m.text)).toEqual([expect.stringMatching(/^I don't have rent prices for Floresville\. Pick or type the closest area/)])
    expect(facts(two[5]).outsideMetro).toBe(true)
    expect(facts(two[5]).place).toBe('Poth')
    expect(two[5].messages.map((m) => m.text).join(' ')).toMatch(/I don't have rental prices for Poth, so your range stands on its own/)
  })

  it('a town with its state goes straight to that state\'s areas; remarks and questions at "Which city?" still go to Ribbit', async () => {
    const town = svc({ metros: async (st) => (st === 'VA' ? [{ label: 'Washington, DC', value: 'Washington, DC' }] : []), findMetros: async () => [] })
    const s = await run('rent', [{ text: '80000' }, { text: 'Ashburn VA' }], town)
    expect(s[2].state.turn).toBe('R2_metro')
    expect(s[2].messages[0].text).toMatch(/^I don't have rent prices for Ashburn\./)
    for (const said of ['card or invest', 'not sure', 'how much is utilities']) {
      const r = await run('rent', [{ text: '80000' }, { text: said }], town)
      expect(r[2].messages[0].text).toBe(`answer to: ${said}`)
    }
  })

  it('the first rent range carries the spending check, then "Which city?" with its chips; the city answer has no invite', async () => {
    const s = await run('rent', [{ text: '80000' }, { chip: 'NYC' }])
    const msgs = s[1].messages
    expect(msgs.map((m) => m.text)).toEqual([expect.stringMatching(/Rent that fits is/), RANGE_SPENDING_CHECK_TEXT, 'Which city?'])
    expect(msgs[1].appAsk).toEqual({ label: 'Check it against my real spending', why: 'spending_check', note: RANGE_SPENDING_CHECK_NOTE })
    expect(msgs[1].appAsk?.note).not.toMatch(/bank/i)
    // Narrowing it down is still one tap.
    expect(s[1].chips.length).toBeGreaterThan(0)
    expect(s[1].events).toContainEqual({ name: 'ribbit_spending_check_shown', props: { turn: 'R2' } })
    expect(s[1].state.invited).toBe(true)
    // The city answer: the range for that city and the next question, no app ask.
    expect(s[2].messages.some((m) => m.appAsk)).toBe(false)
    expect(s[2].events.some((e) => e.name === 'ribbit_app_invite_shown')).toBe(false)
  })

  it('the city answer has the headline card in every version, and says the range stays when no tax changes it', async () => {
    for (const city of ['Austin', 'NYC']) {
      const s = await run('rent', [{ text: '80000' }, { chip: city }])
      const card = s[2].messages.find((m) => m.figure)!
      expect(card.figureLabel).toMatch(/rentals$/)
      expect(card.compare?.label).toBe('Rent that fits')
    }
    // Texas: no state or city tax, so no second "take-home is about…" and no repeated range sentence.
    const tx = await run('rent', [{ text: '80000' }, { chip: 'Austin' }])
    const said = tx[2].messages.map((m) => m.text).join(' ')
    expect(said).toMatch(/^Texas has no state income tax, so your range stays the same\./)
    expect(said).not.toMatch(/take-home is about/)
    // New York: city tax changes it, so the full line stays.
    const ny = await run('rent', [{ text: '80000' }, { chip: 'NYC' }])
    expect(ny[2].messages.map((m) => m.text).join(' ')).toMatch(/take-home is about/)
  })

  it('once offered on the first range, a planning question later gets no second invite', async () => {
    const ask = svc({ ask: async ({ message }) => ({ kind: 'question' as const, reply: `answer to: ${message}`, plan: true }) })
    const s = await run('rent', [{ text: '80000' }, { chip: 'NYC' }, { text: 'should I invest or pay off my card first?' }], ask)
    expect(s[3].messages.map((m) => m.text)).not.toContain(INVITE_TEXT)
  })

  it('NYC charges city tax, as the rent page does for its preset', async () => {
    const s = await run('rent', [{ text: '90000' }, { chip: 'NYC' }])
    const local = localTaxAnnual('NYC', 90_000 - STANDARD_DEDUCTION_2026_SINGLE)
    expect(local).toBeGreaterThan(0)
    expect(facts(s[2]).takeHomeMonthly).toBeCloseTo((NY_TAX.netIncomeAnnual - local) / 12, 6)
    expect(said(s[2])).toContain('city income tax')
  })

  it('any other state and metro, through the same lists; outside a metro has no market data', async () => {
    const metro = await run('rent', [{ text: '70000' }, { chip: '__elsewhere__' }, { text: 'ohio' }, { chip: 'Columbus, OH' }])
    expect(said(metro[3])).toContain('Which area of Ohio')
    expect(facts(metro[4]).market?.median).toBe(1_400)
    const outside = await run('rent', [{ text: '70000' }, { text: 'ohio' }, { chip: '__OTHER__' }])
    expect(facts(outside[3]).market).toBeNull()
    expect(said(outside[3])).toContain("I don't have rental prices outside a metro")
  })

  it('a typed take-home needs no tax call and is said back as take-home', async () => {
    let called = false
    const s = await run('rent', [{ text: '5,176' }], svc({ tax: async () => { called = true; return TAX } }))
    expect(said(s[1])).toContain('On $5,176 a month take-home')
    expect(facts(s[1]).range).toEqual(calculateRentRange(5_176, 0))
    expect(called).toBe(false)
  })

  it('a side question goes to Ribbit; the open question is parked, not asked again', async () => {
    const s = await run('rent', [{ text: '80000' }, { text: 'is that before or after tax?' }, { text: 'what is a roth IRA' }, { text: 'austin' }])
    expect(said(s[2])).toBe('answer to: is that before or after tax?')
    expect(said(s[3])).toBe('answer to: what is a roth IRA')
    expect(s[3].parked).toBe('Which city?')
    expect(s[3].chips.some((c) => c.value === 'Austin')).toBe(true)
    expect(s[2].events.some((e) => e.name === 'ribbit_question_typed')).toBe(true)
    // The answer still lands after two side questions, and the next turn is not parked.
    expect(said(s[4])).toContain('Rentals in Austin')
    expect(s[4].parked).toBeUndefined()
  })

  it('before a tool is picked, a question leaves the four choices up', async () => {
    const s = await run(null, [{ text: 'should I put money into a Roth IRA' }])
    expect(s[1].parked).toBeUndefined()
    expect(s[1].chips.map((c) => c.value)).toEqual(['offer', 'rent', 'paycheck', 'money'])
  })

  it('parks the question the turn asked, even when the turn goes on after it', async () => {
    const s = await run('rent', [{ text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { text: 'do student loans count?' }])
    expect(s[4].parked).toBe('Any monthly debt payments, like a car, student loans or card minimums?')
  })

  it('the first question names the period for each option; a tap opens the number pad and asks nothing again (Nov 29)', async () => {
    for (const flow of ['rent', 'money'] as const) {
      const s0 = start(flow)
      expect(said(s0)).toContain('yearly salary, or your monthly take-home')
      expect(s0.chips).toEqual([{ label: 'Yearly salary', value: 'salary', opensKeyboard: true }, { label: 'Monthly take-home', value: 'take_home', opensKeyboard: true }])
      const yearly = await reply(s0.state, { chip: 'salary' }, svc())
      expect(yearly.messages).toEqual([])
      expect(yearly.input).toBe('money')
      expect(amountHint(yearly.state)).toBe('Yearly salary, like 72,000')
      // Still the open question, so a side question comes back to it.
      expect(yearly.state.ui?.ask).toBe("What's the yearly salary?")
      const monthly = await reply(s0.state, { chip: 'take_home' }, svc())
      expect(monthly.messages).toEqual([])
      expect(amountHint(monthly.state)).toBe('Monthly take-home, like 4,500')
      expect(monthly.state.ui?.ask).toBe('How much take-home lands each month?')
      // The number after the tap is read as the tapped kind.
      const typed = await reply(monthly.state, { text: '4500' }, svc())
      expect(facts(typed)).toMatchObject({ takeHomeFrom: 'typed', takeHomeMonthly: 4_500 })
      expect(amountHint(s0.state)).toBeUndefined()
    }
  })

  it('a number already in the box when Yearly salary or Monthly take-home is tapped is the answer', async () => {
    const yearly = await run('rent', [{ chip: 'salary', typed: '80000' }])
    expect(yearly[1].state.turn).toBe('R2')
    expect(facts(yearly[1])).toMatchObject({ takeHomeFrom: 'salary', salary: 80_000 })
    const monthly = await run('money', [{ chip: 'take_home', typed: '4500' }])
    expect(facts(monthly[1])).toMatchObject({ takeHomeFrom: 'typed', takeHomeMonthly: 4_500 })
    const words = await run('rent', [{ chip: 'salary', typed: 'not sure' }])
    expect(words[1].state.turn).toBe('R1_amount')
    expect(words[1].messages).toEqual([])
  })

  it('the first win comes after one answer', async () => {
    const s = await run('rent', [{ text: '80000' }])
    expect(s[1].events.some((e) => e.name === 'ribbit_win_shown' && e.props.turn === 'R2')).toBe(true)
  })
})

describe('offer flow', () => {
  it('match known: the package from computeOfferValue on entered terms only', async () => {
    const s = await run('offer', [
      { text: '75000' }, { chip: 'Austin' }, { chip: 'none' }, { chip: 'known' }, { text: '100% up to 4%' }, { chip: 'put_in' },
    ])
    const value = computeOfferValue({
      salary: 75_000, bonusPct: 0, matchRatePct: 100, matchUpToPct: 4, hsaMonthly: 0, healthcarePremium: 0, rsuAnnual: 0,
      signingBonus: 0, showEspp: false, esppContrib: 0, esppDiscount: 0, ptoDays: MARKET_PTO_DAYS, rentMonthly: 0, savingsPct: 20,
    }, TAX)!
    expect(said(s[5])).toContain(`worth $${Math.round(value.totalPackage).toLocaleString('en-US')} a year`)
    expect(said(s[6])).toContain('Put in 4%')
    expect(said(s[6])).toContain('adds $500 a month')
  })

  it('a bare percentage is confirmed, not assumed', async () => {
    const s = await run('offer', [{ text: '75000' }, { chip: 'Austin' }, { chip: 'none' }, { text: '4%' }])
    expect(said(s[4])).toContain('dollar for dollar up to 4%')
  })

  it('match unknown: no match math, ask HR', async () => {
    const s = await run('offer', [{ text: '75000' }, { chip: 'Austin' }, { chip: 'none' }, { chip: 'unknown' }])
    expect(said(s[4])).toContain('Ask HR')
    expect(facts(s[4]).matchRatePct).toBeUndefined()
  })

  describe('benefits guide at O4', () => {
    const field = (value: number) => ({ value, confidence: 0.9, quote: 'q' })
    const toO4 = [{ text: '75000' }, { chip: 'Austin' }, { chip: 'none' }] as Reply[]

    it('a read match goes straight to the package, with the HSA and premium in it as on the tool page', async () => {
      const s = await run('offer', [...toO4, { benefits: { parsed: { matchRatePct: field(100), matchUpToPct: field(4), employerHsaAnnual: field(600), healthcarePremiumMonthly: field(80) } } }])
      expect(s[3].chips[0]).toEqual({ label: 'Upload my benefits guide', value: '__upload_benefits__' })
      const back = s[4].messages[0]
      expect(back.math).toEqual([
        { label: '401k match', value: '100% up to 4% of salary' },
        { label: 'Employer HSA', value: '$600/yr' },
        { label: 'Your health premium', value: '$80/mo' },
      ])
      expect(s[4].state.turn).toBe('O5')
      const value = computeOfferValue({
        salary: 75_000, bonusPct: 0, matchRatePct: 100, matchUpToPct: 4, hsaMonthly: 50, healthcarePremium: 80, rsuAnnual: 0,
        signingBonus: 0, showEspp: false, esppContrib: 0, esppDiscount: 0, ptoDays: MARKET_PTO_DAYS, rentMonthly: 0, savingsPct: 20,
      }, TAX)!
      expect(said(s[4])).toContain(`worth $${Math.round(value.totalPackage).toLocaleString('en-US')} a year`)
      expect(s[4].events.map((e) => e.name)).toEqual(expect.arrayContaining(['ribbit_benefits_read', 'ribbit_win_shown']))
    })

    it('no match in the guide: says so and keeps the question, without the upload chip', async () => {
      const s = await run('offer', [...toO4, { benefits: { parsed: { employerHsaAnnual: field(600) } } }])
      expect(said(s[4])).toContain("couldn't find the 401k match")
      expect(s[4].state.turn).toBe('O4')
      expect(s[4].chips.map((c) => c.value)).not.toContain('__upload_benefits__')
      expect(facts(s[4]).hsaMonthly).toBe(50)
    })

    it('a 0% match is no match', async () => {
      const s = await run('offer', [...toO4, { benefits: { parsed: { matchRatePct: field(0), matchUpToPct: field(0) } } }])
      expect(said(s[4])).toContain('No match, so nothing to collect there.')
      expect(facts(s[4]).match).toBe('none')
    })

    it('a failed read keeps the question and its chips', async () => {
      const s = await run('offer', [...toO4, { benefits: { failed: 'no_fields' } }])
      expect(said(s[4])).toBe("I couldn't find the match in that one. It may be a scan I can't read. The answers below work just as well.")
      expect(s[4].state.turn).toBe('O4')
      expect(s[4].chips).toEqual(s[3].chips)
    })
  })

  it('the first question offers Yearly and Hourly, as the rent question offers its two', async () => {
    const s = await run('offer', [{ chip: 'hourly' }, { text: '$19.50, 30 hours' }])
    expect(said(s[0])).toBe("Congrats on the offer. What's the base pay? A yearly salary or an hourly rate both work.")
    expect(s[0].chips).toEqual([{ label: 'Yearly salary', value: 'salary', opensKeyboard: true }, { label: 'Hourly', value: 'hourly', opensKeyboard: true }])
    expect(s[1].messages).toEqual([])
    expect(amountHint(s[1].state)).toBe('Hourly rate, 40 hours a week')
    expect(s[1].state.ui?.ask).toBe("What's the hourly rate?")
    expect(s[1].chips).toEqual([{ label: "It's a yearly salary", value: 'salary', opensKeyboard: true }])
    expect(facts(s[2])).toMatchObject({ payBasis: 'hourly', hourlyRate: 19.5, hoursPerWeek: 30, salary: 30_420 })
    expect(said(s[2])).toContain("At $19.50 an hour, 30 hours a week, that's about $30,420 a year.")
    expect(s[2].state.turn).toBe('O2')
  })

  it('a number already in the box when Yearly or Hourly is tapped is the answer, not cleared and asked again', async () => {
    const yearly = await run('offer', [{ chip: 'salary', typed: '85000' }])
    expect(yearly[1].state.turn).toBe('O2')
    expect(facts(yearly[1])).toMatchObject({ payBasis: 'salary', salary: 85_000 })
    const hourly = await run('offer', [{ chip: 'hourly', typed: '19.50' }])
    expect(facts(hourly[1])).toMatchObject({ payBasis: 'hourly', hourlyRate: 19.5, hoursPerWeek: 40, salary: 40_560 })
    // "85" after Yearly could still be $85 an hour: asked, as when it's typed after the tap.
    const unsure = await run('offer', [{ chip: 'salary', typed: '85' }])
    expect(said(unsure[1])).toBe('Is that $85 an hour, or $85,000 a year?')
    // Words in the box aren't pay: the tap asks for the amount as before.
    const words = await run('offer', [{ chip: 'salary', typed: 'not sure yet' }])
    expect(words[1].state.turn).toBe('O1_amount')
  })

  it('under the amount question, the other pay type switches without starting over', async () => {
    const s = await run('offer', [{ chip: 'salary' }, { chip: 'hourly' }, { text: '22' }])
    expect(s[1].messages).toEqual([])
    expect(amountHint(s[1].state)).toBe('Yearly base salary, like 85,000')
    expect(s[1].chips.map((c) => c.label)).toEqual(["It's hourly"])
    expect(amountHint(s[2].state)).toBe('Hourly rate, 40 hours a week')
    expect(facts(s[3])).toMatchObject({ payBasis: 'hourly', hourlyRate: 22, salary: 45_760 })
  })

  it('after Hourly, the rate alone (all a phone number pad can type) is read at 40 hours a week', async () => {
    const s = await run('offer', [{ chip: 'hourly' }, { text: '19.50' }])
    expect(facts(s[2])).toMatchObject({ payBasis: 'hourly', hourlyRate: 19.5, hoursPerWeek: 40, salary: 40_560 })
    expect(said(s[2])).toContain("At $19.50 an hour, 40 hours a week, that's about $40,560 a year.")
    expect(s[2].state.turn).toBe('O2')
  })

  it('a typed "19.50" is an hourly rate, not $20 a year sent to Ribbit', async () => {
    let asked = 0
    const s = await run('offer', [{ text: '19.50' }, { chip: 'Austin' }], svc({ ask: async () => { asked++; return null } }))
    expect(asked).toBe(0)
    expect(facts(s[1])).toMatchObject({ payBasis: 'hourly', hourlyRate: 19.5, hoursPerWeek: 40, salary: 40_560 })
    expect(said(s[2])).toContain('Anything on top of the pay?'.toLowerCase())
    expect(s[2].chips.map((c) => c.label)).toContain('Just the pay')
    const math = await reply(s[2].state, { chip: '__math__' }, svc())
    expect(math.messages[0].math?.[0]).toEqual({ label: '$19.50 an hour, 40 hours a week, 52 weeks', value: '$40,560' })
  })

  it('a bare "95" is asked, an hour or a year, rather than guessed', async () => {
    const s = await run('offer', [{ text: '95' }])
    expect(said(s[1])).toBe('Is that $95 an hour, or $95,000 a year?')
    expect(s[1].chips.map((c) => c.value)).toEqual(['hourly', 'salary'])
    const year = await reply(s[1].state, { chip: 'salary' }, svc())
    expect(facts(year)).toMatchObject({ payBasis: 'salary', salary: 95_000 })
    const hour = await reply(s[1].state, { text: 'an hour' }, svc())
    expect(facts(hour)).toMatchObject({ payBasis: 'hourly', hourlyRate: 95, salary: 197_600 })
    const typed = await reply(s[1].state, { text: '$95,000' }, svc())
    expect(facts(typed).salary).toBe(95_000)
  })

  it('compare another offer: priced in the same place, the difference a month and a year, then back to this offer', async () => {
    const tax = async (salary: number) => ({ ...TAX, netIncomeAnnual: salary * 0.8 })
    const s = await run('offer', [{ text: '85000' }, { chip: 'Austin' }, { chip: 'compare' }, { text: '95k' }, { chip: 'none' }, { chip: 'none' }, { chip: 'later' }], svc({ tax }))
    expect(said(s[3])).toBe("What's the other offer's base pay, yearly or hourly? I'll price it in Austin too.")
    const thisOne = (85_000 * 0.8) / 12
    const other = (95_000 * 0.8) / 12
    expect(said(s[4])).toContain(`At $95,000, the other offer takes home about $${Math.round(other).toLocaleString('en-US')} a month in Austin`)
    expect(said(s[4])).toContain(`$${Math.round(other - thisOne).toLocaleString('en-US')} a month more than this one`)
    expect(said(s[4])).toContain('Back to this offer. Anything on top of the salary?')
    expect(s[4].chips.map((c) => c.value)).not.toContain('compare')
    expect(s[4].events).toContainEqual({ name: 'ribbit_offer_compared', props: { turn: 'O3', other_more: true } })
    expect(facts(s[4]).takeHomeMonthly).toBeCloseTo(thisOne)
    const card = s[7].messages.find((m) => m.planCard)!
    expect(card.planCard!.known.map((r) => r.label)).toEqual(['Take-home in Austin', 'The other offer, take-home'])
  })

  it('a typed "I have another offer" at the extras question opens the compare, and takes a pay typed with it', async () => {
    const tax = async (salary: number) => ({ ...TAX, netIncomeAnnual: salary * 0.8 })
    const s = await run('offer', [{ text: '85000' }, { chip: 'Austin' }, { text: 'I have another offer' }, { text: '$22/hr' }], svc({ tax }))
    expect(s[3].state.turn).toBe('O3_compare')
    expect(said(s[4])).toContain('At $22 an hour, 40 hours a week, the other offer takes home')
    expect(said(s[4])).toContain('a month less than this one')
    const once = await run('offer', [{ text: '85000' }, { chip: 'Austin' }, { text: 'I have another offer for $22/hr' }])
    expect(facts(once[3]).compareSalary).toBe(45_760)
  })

  it('offer to rent carries take-home and city, and asks nothing twice', async () => {
    const s = await run('offer', [{ text: '75000' }, { chip: 'Austin' }, { chip: 'none' }, { chip: 'none' }, { chip: 'yes' }])
    expect(s[5].state.flow).toBe('rent')
    expect(said(s[5])).toContain('Rentals in Austin')
    expect(said(s[5])).not.toContain('Which city?')
  })
})

describe('typed answers Ribbit reads', () => {
  it('applies the value Ribbit found in the words', async () => {
    const s = await run('rent', [{ text: 'about eighty grand' }], svc({ ask: async () => ({ kind: 'step' as const, value: '80000' }) }))
    expect(facts(s[1]).salary).toBe(80_000)
    expect(said(s[1])).toContain('Which city?')
  })

  it('a value Ribbit read that still does not fit says it was not caught, not that Ribbit is down (Nov 10: "4600")', async () => {
    const echo = svc({ ask: async ({ message }) => ({ kind: 'step' as const, value: message }) })
    const s = await run('rent', [{ text: '80000' }, { text: 'what about 4600?' }], echo)
    expect(s[2].messages.map((m) => m.text)).toEqual([NOT_CAUGHT_TEXT])
    expect(s[2].state.turn).toBe('R2')
    expect(s[2].chips.map((c) => c.value)).toContain('NYC')
    // "4600" itself no longer reaches Ribbit there: an amount alone is asked about (Dec 3).
    const n = await run('rent', [{ text: '80000' }, { text: '4600' }], echo)
    expect(said(n[2])).toBe('Is $4,600 your yearly salary, or your monthly take-home?')
  })
})

describe('D.C. at the city question (Nov 12)', () => {
  const dc = { label: 'Washington, DC', value: 'Washington, DC' }
  const places = svc({
    metros: async (st) => (st === 'DC' ? [dc] : st === 'WA' ? [{ label: 'Seattle, WA', value: 'Seattle, WA' }, { label: 'Olympia, WA', value: 'Olympia, WA' }] : []),
    findMetros: async (city) => (city.toLowerCase() === 'washington' ? [{ ...dc, stateCode: 'DC' }] : []),
    ask: async ({ message }) => ({ kind: 'step' as const, value: message }),
  })

  it('"DC" is the Washington, DC metro, with no one-option "Which area of D.C.?"', async () => {
    for (const typed of ['DC', 'D.C.', 'washington dc']) {
      const s = await run('rent', [{ text: '80000' }, { text: typed }], places)
      expect(facts(s[2]).region?.regionName).toBe('Washington, DC')
      expect(said(s[2])).not.toMatch(/Which area/)
    }
  })

  it('"DC" typed at Washington state\'s areas starts the place over and lands on D.C.', async () => {
    const s = await run('rent', [{ text: '80000' }, { chip: '__elsewhere__' }, { text: 'washington' }, { text: 'DC' }], places)
    expect(s[3].state.turn).toBe('R2_metro')
    expect(facts(s[4]).region?.regionName).toBe('Washington, DC')
    expect(facts(s[4]).stateCode).toBe('DC')
  })
})

describe('prompts to use WeLeap (the text thread\'s rules)', () => {
  const planAsk = svc({ ask: async ({ message }) => ({ kind: 'question' as const, reply: `answer to: ${message}`, plan: /what should i do|card or invest/i.test(message) }) })

  it('a planning question before a tool gets the answer, then the offer to work it out with their numbers, once', async () => {
    const s = await run(null, [{ text: 'I am saving $1000 a month, what should I do with it' }, { chip: 'not_now' }, { text: 'should I pay off my card or invest' }], planAsk)
    expect(s[1].messages.map((m) => m.text)).toEqual(['answer to: I am saving $1000 a month, what should I do with it', MONEY_OFFER_TEXT])
    expect(s[1].chips.map((c) => c.value)).toEqual(['money', 'not_now'])
    expect(s[1].messages.some((m) => m.appAsk || m.planCard)).toBe(false)
    expect(facts(s[1]).mentionedSaving).toBe(1000)
    // Not now: back to the three choices; a later planning question is just answered.
    expect(s[2].chips.map((c) => c.value)).toEqual(['offer', 'rent', 'paycheck', 'money'])
    expect(s[3].messages.map((m) => m.text)).toEqual(['answer to: should I pay off my card or invest'])
  })

  it('after the invite, a planning question ends with its benefit line and a small link, at most twice', async () => {
    const line = 'Connected, WeLeap ranks your actual debts by interest rate and shows where extra payments save the most.'
    const benefitAsk = svc({ ask: async ({ message }) => ({ kind: 'question' as const, reply: `answer to: ${message}`, plan: true, benefit: line, topic: 'debt' }) })
    // Mid-flow in the money chat (no offer on its first answer), so the first planning question gets the thread's invite.
    const s = await run('money', [{ text: '80000' }, { text: 'what should I do with my savings' }, { text: 'card or invest' }, { text: 'which debt first' }, { text: 'and the loan' }], benefitAsk)
    // The first planning question: the invite, never a benefit line.
    expect(s[2].messages.some((m) => m.text === line)).toBe(false)
    expect(s[2].messages.some((m) => m.text === INVITE_TEXT)).toBe(true)
    // The next two: the answer, then the line with a quiet link; no invite again.
    for (const step of [s[3], s[4]]) {
      expect(step.messages.map((m) => m.text)).toEqual([expect.stringMatching(/^answer to:/), line])
      expect(step.messages[1].appAsk).toEqual(expect.objectContaining({ why: 'benefit', quiet: true, label: 'Get my plan' }))
      expect(step.messages.some((m) => m.text === INVITE_TEXT)).toBe(false)
      expect(step.events.some((e) => e.name === 'ribbit_benefit_line_shown')).toBe(true)
    }
    // A third: the answer alone.
    expect(s[5].messages.map((m) => m.text)).toEqual(['answer to: and the loan'])
  })

  it('mid-flow: the line and the button with the question parked; the card waits for the ending', async () => {
    const s = await run('money', [{ text: '80000' }, { text: 'what should I do with my savings' }], planAsk)
    const invite = s[2].messages.find((m) => m.appAsk)!
    expect(invite.appAsk?.why).toBe('plan_invite')
    expect(invite.planCard).toBeUndefined()
    expect(s[2].parked).toBeTruthy()
  })

  it('rent: after the offer on the range, a planning question at "Which city?" is answered, with no second invite', async () => {
    const s = await run('rent', [{ text: '80000' }, { text: 'what should I do with my savings' }], planAsk)
    expect(s[2].messages.some((m) => m.appAsk?.why === 'plan_invite')).toBe(false)
    expect(s[2].messages.some((m) => m.text === INVITE_TEXT)).toBe(false)
  })

  it('an account question gets the hand-off first (the one invite), then the app link', async () => {
    const acct = svc({ ask: async ({ message }) => (/savings rate|401k/.test(message) ? { kind: 'account' as const } : { kind: 'question' as const, reply: 'ok', plan: true }) })
    const s = await run(null, [{ text: 'what is my savings rate' }, { text: 'and my 401k' }, { text: 'what should I do with it' }], acct)
    expect(s[1].messages).toEqual([expect.objectContaining({ text: HANDOFF_TEXT, appAsk: expect.objectContaining({ why: 'account' }) })])
    expect(s[2].messages).toEqual([expect.objectContaining({ text: APP_LINK_TEXT, appAsk: expect.objectContaining({ why: 'account' }) })])
    expect(s[3].messages.some((m) => m.appAsk)).toBe(false)
  })

  it('rent: the spending check after the pick, once, and a typed start date still lands', async () => {
    const s = await run('rent', [{ text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { chip: 'none' }, { chip: 'pick' }, { chip: 'low' }, { text: 'next month' }])
    const check = s[6].messages.find((m) => m.appAsk)!
    expect(check.appAsk).toEqual(expect.objectContaining({ label: 'Check it against my real spending', why: 'spending_check' }))
    expect(check.text).toContain(`Before you sign at $${facts(s[6]).pick!.toLocaleString('en-US')}`)
    expect(check.appAsk?.note).toBe(`Free in WeLeap. See last month's spending next to $${facts(s[6]).pick!.toLocaleString('en-US')} rent, and what's left.`)
    expect(check.appAsk?.note).not.toMatch(/bank/i)
    expect(s[6].chips.map((c) => c.value)).toEqual(['keep'])
    expect(s[6].events.some((e) => e.name === 'ribbit_spending_check_shown')).toBe(true)
    expect(facts(s[7]).start).toBe('next_month')
  })

  it('rent: the ending is the plan card', async () => {
    const s = await run('rent', [
      { text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { chip: 'yes' }, { text: '200' }, { chip: 'pick' }, { chip: 'low' }, { chip: 'keep' }, { chip: 'next_month' }, { chip: 'cushion' },
    ])
    const end = s[10]
    const card = end.messages.find((m) => m.planCard)!
    const f = facts(end)
    expect(card.text).toBe(PLAN_PREVIEW_TEXT)
    expect(card.planCard!.known.map((r) => r.label)).toEqual(['Take-home', 'Rent', 'Debt payments', 'Rebuilding savings'])
    expect(card.planCard!.known[3].value).toBe(`$${f.perCheck!.toLocaleString('en-US')} a paycheck to $${f.upfront!.high.toLocaleString('en-US')}`)
    expect(card.planCard!.locked[1]).toBe(`Does $${f.pick!.toLocaleString('en-US')} still fit after that?`)
    expect(card.appAsk).toEqual(expect.objectContaining({ label: 'Save my plan and unlock the rest', why: 'plan_preview' }))
    expect(end.events.some((e) => e.name === 'ribbit_plan_preview_shown')).toBe(true)
    expect(end.messages.some((m) => /watch|by text/i.test(m.text))).toBe(false)
  })

  it('rent: signing at the top of the range goes from the upfront cash straight to the plan card', async () => {
    const s = await run('rent', [
      { text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { chip: 'yes' }, { text: '200' }, { chip: 'pick' }, { chip: 'high' }, { chip: 'keep' }, { chip: 'next_month' },
    ])
    const end = s[9]
    expect(end.state.turn).toBe('R8')
    expect(end.messages[0]).toMatchObject({ turn: 'R6', figureLabel: 'Cash to have before you move' })
    expect(end.messages.find((m) => m.planCard)?.text).toBe(PLAN_PREVIEW_TEXT)
    expect(end.messages.some((m) => /by text/i.test(m.text))).toBe(false)
  })

  it('offer: the first take-home, before state tax and the city, carries no app ask', async () => {
    const s = await run('offer', [{ text: '85000' }])
    expect(s[1].messages.map((m) => m.text)).toEqual([expect.stringMatching(/take-home before state tax/), 'Which city is the job in?'])
    expect(s[1].messages.some((m) => m.appAsk)).toBe(false)
    expect(s[1].events.map((e) => e.name)).not.toContain('ribbit_spending_check_shown')
    expect(s[1].state.invited).toBeFalsy()
  })

  it("offer: the take-home in the job's city carries the first-paycheck ask, then comparing another offer and the extras question", async () => {
    const s = await run('offer', [{ text: '85000' }, { chip: 'Austin' }])
    const msgs = s[2].messages
    expect(msgs.map((m) => m.text)).toEqual([
      expect.stringMatching(/take-home/), TAKEHOME_SPENDING_CHECK_TEXT,
      'Weighing another offer? I can put the two side by side. Otherwise, anything on top of the salary?',
    ])
    expect(msgs[1].appAsk).toEqual({ label: 'Plan my first paycheck', why: 'spending_check', note: TAKEHOME_SPENDING_CHECK_NOTE })
    expect(msgs[1].appAsk?.note).not.toMatch(/bank/i)
    expect(TAKEHOME_SPENDING_CHECK_TEXT).not.toMatch(/—/)
    expect(s[2].chips.map((c) => c.value)).toEqual(['compare', 'signing', 'bonus', 'equity', 'none', '__math__'])
    expect(s[2].events).toContainEqual({ name: 'ribbit_spending_check_shown', props: { turn: 'O3' } })
    expect(s[2].state).toMatchObject({ turn: 'O3', invited: true })
  })

  it('offer: the hourly path gets the same ask, once, and comparing another offer brings no second', async () => {
    const s = await run('offer', [{ chip: 'hourly' }, { text: '$19.50, 30 hours' }, { chip: 'Austin' }, { chip: 'compare' }, { text: '24' }])
    expect(s.flatMap((x) => x.messages).filter((m) => m.appAsk?.why === 'spending_check')).toHaveLength(1)
    expect(s[3].messages.filter((m) => m.appAsk?.why === 'spending_check')).toHaveLength(1)
    expect(facts(s[3]).rangeSpendingCheckShown).toBe(true)
  })

  it('offer: a planning question at "Which city is the job in?" brings the invite there, and the city take-home no second', async () => {
    const s = await run('offer', [{ text: '80000' }, { text: 'what should I do with my savings' }, { chip: 'Austin' }], planAsk)
    expect(s[2].messages.filter((m) => m.appAsk)).toHaveLength(1)
    expect(s[3].messages.some((m) => m.appAsk)).toBe(false)
    expect(s[3].events.map((e) => e.name)).not.toContain('ribbit_spending_check_shown')
  })

  it('offer: No match or Skip goes on to rent with no second spending check; the ending carries the plan ask', async () => {
    for (const steps of [
      [{ text: '85000' }, { chip: 'Austin' }, { chip: 'none' }, { chip: 'none' }],
      [{ text: '85000' }, { chip: 'Austin' }, { chip: 'none' }, { chip: 'known' }, { text: '100% up to 4%' }, { chip: 'skip' }],
    ]) {
      const s = await run('offer', steps)
      expect(s.flatMap((x) => x.messages).filter((m) => m.appAsk).map((m) => m.appAsk?.why)).toEqual(['spending_check'])
      expect(s[2].messages.some((m) => m.appAsk?.why === 'spending_check')).toBe(true)
      expect(said(s[s.length - 1])).toContain('Want to work that out properly?')
      const end = await reply(s[s.length - 1].state, { chip: 'later' }, svc())
      expect(end.messages.filter((m) => m.appAsk).map((m) => m.appAsk?.why)).toEqual(['plan_preview'])
    }
  })

  it('offer: the spending check after the 401k, then rent, and Later ends on the offer card', async () => {
    const s = await run('offer', [
      { text: '85000' }, { chip: 'Austin' }, { chip: 'none' }, { chip: 'known' }, { text: '100% up to 4%' }, { chip: 'put_in' }, { chip: 'keep' }, { chip: 'later' },
    ])
    const check = s[6].messages.find((m) => m.appAsk)!
    expect(check.appAsk?.why).toBe('spending_check')
    expect(check.text).toContain('Want to check before you tell HR?')
    expect(check.appAsk?.note).toMatch(/^Free in WeLeap\. See last month's spending next to \$[\d,]+ take-home, before and after the 4%\.$/)
    expect(said(s[7])).toContain('Want to work that out properly?')
    const card = s[8].messages.find((m) => m.planCard)!
    expect(card.planCard!.known.map((r) => r.label)).toEqual(['Take-home in Austin', 'Offer worth, with the match', '401(k) at 4%', 'What the 4% costs you'])
    expect(card.planCard!.locked).toContain('Did the 4% actually come out?')
    expect(s[8].state.turn).toBe('O8')
  })

  it('at the picker the four choices stay up, captioned as tasks', async () => {
    const s = await run(null, [{ text: 'what is a roth ira' }])
    expect(s[1].chipsLabel).toBe('Or work out with Ribbit:')
    expect(s[1].chips.map((c) => c.label)).toEqual(["What's my job offer worth?", 'Rent I can afford', 'Where should my first paycheck go?', 'Where should my money go?'])
  })
})

describe('card payoff', () => {
  it('clears or says it never will', () => {
    expect(monthsToClear(3_000, 24, 350)).toBe(10)
    expect(monthsToClear(30_000, 24, 350)).toBe(Infinity)
  })
})

describe('Where should my money go?', () => {
  it('an hourly rate at the first question is pay, said back as the year it comes to', async () => {
    const s = await run('money', [{ text: '$18 an hour, 30 hours a week' }])
    expect(facts(s[1])).toMatchObject({ payBasis: 'hourly', hourlyRate: 18, hoursPerWeek: 30, salary: 28_080 })
    expect(said(s[1])).toMatch(/^At \$18 an hour, 30 hours a week, that's about \$28,080 a year, and take-home before state tax is about \$[\d,]+ a month\. Where do you live\?$/)
    const bare = await run('money', [{ chip: 'salary' }, { text: '95' }])
    expect(said(bare[2])).toBe('Is that $95 an hour, or $95,000 a year?')
    const year = await reply(bare[2].state, { text: 'a year' }, svc())
    expect(facts(year)).toMatchObject({ payBasis: 'salary', salary: 95_000 })
    expect(year.state.turn).toBe('M2')
  })

  it('"can I afford a car?" gets the offer; loan numbers typed instead fold into the question and get it once more', async () => {
    const asks: Array<{ flow: string; message: string }> = []
    const ask = svc({ ask: async ({ flow, message }) => {
      asks.push({ flow, message })
      return { kind: 'question' as const, reply: `answer to: ${message}`, plan: false }
    } })
    const s = await run(null, [
      { text: 'I want to see if I can afford to buy a car' }, { text: '20K, 14% APR, 5 years' }, { text: 'is that a lot?' },
      { chip: 'money' }, { text: '85000' }, { text: 'Texas' }, { text: '1600' }, { chip: 'none' }, { chip: 'unknown' },
    ], ask)
    // The reader called it a general question; the page still offers to work it out with their numbers.
    expect(s[1].messages.map((m) => m.text)).toEqual(['answer to: I want to see if I can afford to buy a car', MONEY_OFFER_TEXT])
    expect(s[2].messages.map((m) => m.text)).toEqual(['answer to: 20K, 14% APR, 5 years', MONEY_REOFFER_TEXT])
    expect(s[2].chips.map((c) => c.value)).toEqual(['money', 'not_now'])
    // Once in words; the chips stay.
    expect(s[3].messages.map((m) => m.text)).toEqual(['answer to: is that a lot?'])
    expect(s[3].chips.map((c) => c.value)).toEqual(['money', 'not_now'])
    expect(asks.at(-1)).toEqual({ flow: 'money', message: 'I want to see if I can afford to buy a car 20K, 14% APR, 5 years is that a lot?' })
  })

  it('with the offer on screen, a typed "yes" starts the money flow and a typed "no" is "Not now"', async () => {
    const asks: string[] = []
    const ask = svc({ ask: async ({ message }) => { asks.push(message); return { kind: 'question' as const, reply: `answer to: ${message}`, plan: false } } })
    const y = await run(null, [{ text: 'can I afford a car?' }, { text: 'yes' }], ask)
    expect(y[2].state.turn).toBe('M1')
    expect(asks).toEqual(['can I afford a car?'])
    const n = await run(null, [{ text: 'can I afford a car?' }, { text: 'no thanks' }, { text: '20K, 14% APR, 5 years' }], ask)
    expect(n[2].state.facts.moneyDeclined).toBe(true)
    expect(n[3].messages.map((m) => m.text)).toEqual(['answer to: 20K, 14% APR, 5 years'])
    // Without an offer on screen, "yes" is still a question for Ribbit.
    const bare = await run(null, [{ text: 'yes' }], ask)
    expect(bare[1].state.turn).toBe('P0')
  })

  it('the question that led to the order gets a line even when no answer comes back', async () => {
    const ask = svc({ ask: async ({ flow, message }) => (flow === 'money' ? null : { kind: 'question' as const, reply: `answer to: ${message}`, plan: true }) })
    const s = await run(null, [{ text: 'is now a good time to buy a car?' }, { chip: 'money' }, { text: '85000' }, { text: 'Texas' }, { text: '1600' }, { chip: 'none' }, { chip: 'unknown' }], ask)
    const texts = s[s.length - 1].messages.map((m) => m.text)
    expect(texts).toContain(MONEY_BACK_FAILED_TEXT)
  })

  it('"is now a good time?" and "I want to buy" questions get the offer even when Ribbit calls them general', async () => {
    const ask = svc({ ask: async ({ message }) => ({ kind: 'question' as const, reply: `answer to: ${message}`, plan: false }) })
    for (const q of ['I want to buy a car, is now a good time?', 'thinking about buying a house', 'can I afford a $30k wedding?', 'Should I start saving for a house down payment?']) {
      const s = await run(null, [{ text: q }], ask)
      expect(s[1].chips.map((c) => c.value)).toEqual(['money', 'not_now'])
    }
  })

  it('"Not now" ends the money offer for the thread', async () => {
    const ask = svc({ ask: async ({ message }) => ({ kind: 'question' as const, reply: `answer to: ${message}`, plan: false }) })
    const s = await run(null, [{ text: 'can I afford a car?' }, { chip: 'not_now' }, { text: '20K, 14% APR, 5 years' }], ask)
    expect(s[3].messages.map((m) => m.text)).toEqual(['answer to: 20K, 14% APR, 5 years'])
    expect(s[3].chipsLabel).toBe('Or work out with Ribbit:')
  })

  it('a question that led here (buying a car) is answered at the order, with the money numbers', async () => {
    const asks: Array<{ flow: string; message: string; money: boolean }> = []
    const carAsk = svc({ ask: async ({ flow, message, facts: f }) => {
      asks.push({ flow, message, money: Boolean(f.takeHomeMonthly) })
      return { kind: 'question' as const, reply: `answer to: ${message}`, plan: /car/i.test(message) }
    } })
    const s = await run(null, [
      { text: 'I want to buy a car, is now a good time?' }, { chip: 'money' },
      { text: '85000' }, { text: 'Texas' }, { text: '1600' }, { chip: 'none' }, { chip: 'unknown' },
    ], carAsk)
    expect(s[1].messages.map((m) => m.text)).toEqual(['answer to: I want to buy a car, is now a good time?', MONEY_OFFER_TEXT])
    const result = s[s.length - 1]
    const texts = result.messages.map((m) => m.text)
    // After the order, the car question again, answered by the reader with the four answers in hand.
    const order = texts.indexOf("Here's where your next dollar goes, in order.")
    // For someone who has already done the steps before retirement (the flow never asks what they have saved); the
    // order covers everyone else.
    const back = texts.findIndex((t) => /^Back to your question\. If you've already got your full 401\(k\) match and about \$[\d,]+ set aside: answer to: I want to buy a car, is now a good time\? If not, start with the order above\.$/.test(t ?? ''))
    expect(order).toBeGreaterThanOrEqual(0)
    expect(back).toBeGreaterThan(order)
    expect(back).toBeLessThan(texts.indexOf('Want me to keep this as your plan?'))
    expect(asks.at(-1)).toEqual({ flow: 'money', message: 'I want to buy a car, is now a good time?', money: true })
    // Once: a later step does not answer it again.
    expect(facts(result).moneyQuestion).toBeUndefined()
  })

  it('four questions, then the order worked out in code, then the plan card full of their numbers', async () => {
    const s = await run('money', [
      { text: '85000' }, { text: 'Texas' }, { text: '1600' }, { text: 'Card, 4000 at 22%, I pay 150' },
      { chip: 'known' }, { text: '100% up to 4%' }, { chip: 'keep' },
    ])
    expect(said(s[0])).toContain("yearly salary, or your monthly take-home")
    expect(said(s[2])).toContain("What's your rent each month?")
    expect(facts(s[2]).takeHomeMonthly).toBeCloseTo(61_000 / 12, 0)
    expect(said(s[3])).toContain('Any card or loan balances?')
    expect(facts(s[4]).debt).toEqual({ balance: 4000, aprPct: 22, payment: 150, kind: 'card' })
    const order = s[6].messages.find((m) => m.order)!.order!
    expect(order.map((o) => o.key)).toEqual(['match', 'debt', 'emergency', 'retirement'])
    expect(order[0].detail).toMatch(/^Put in 4% of pay, \$283 a month, and your employer adds \$283\./)
    expect(s[6].chips.map((c) => c.value)).toEqual(['keep', '__math__'])
    const card = s[7].messages.find((m) => m.planCard)!
    expect(card.planCard!.known.map((r) => r.label)).toEqual(['Take-home', 'Rent', '401(k) at 4%, with the match', '22% debt', 'Emergency fund goal'])
    expect(card.appAsk).toEqual(expect.objectContaining({ why: 'plan_preview' }))
    expect(s[7].state.turn).toBe('M8')
  })

  it('a debt given in pieces is asked for what is missing, one thing at a time', async () => {
    const s = await run('money', [{ text: '5000' }, { text: '1500' }, { text: 'about 3000 on a card' }, { text: '24' }, { text: '120' }, { chip: 'none' }])
    expect(said(s[3])).toBe("What's the interest rate on the card?")
    expect(said(s[4])).toBe('What do you pay on the card a month?')
    expect(facts(s[5]).debt).toEqual({ balance: 3000, aprPct: 24, payment: 120, kind: 'card' })
    expect(s[6].messages.find((m) => m.order)!.order!.map((o) => o.key)).toEqual(['debt', 'emergency', 'retirement'])
  })

  it('from the picker, a planning question leads into the flow', async () => {
    const planAsk = svc({ ask: async ({ message }) => ({ kind: 'question' as const, reply: `answer to: ${message}`, plan: true }) })
    const s = await run(null, [{ text: 'should I pay off my card or invest?' }, { chip: 'money' }], planAsk)
    expect(s[2].state.flow).toBe('money')
    expect(s[2].state.turn).toBe('M1')
  })

  it('after an offer turns into rent, the plan card keeps the 401(k) it worked out', async () => {
    const s = await run('offer', [{ text: '85000' }, { chip: 'Austin' }, { chip: 'none' }, { chip: 'known' }, { text: '100% up to 4%' }, { chip: 'put_in' }, { chip: 'rent' }, { chip: 'yes' }])
    const f = facts(s[s.length - 1])
    expect(f.electionMonthlyIn).toBeGreaterThan(0)
    expect(s[s.length - 1].state.flow).toBe('rent')
  })

  it('"card", the Credit card button, or "yes" with no numbers is an answer: Ribbit asks for the balance, then the rest', async () => {
    for (const first of [{ text: 'card' }, { chip: 'card' }, { text: 'card balance' }]) {
      const s = await run('money', [{ chip: 'take_home' }, { text: '8561' }, { text: '2000' }, first, { text: '4200' }, { text: '24%' }, { text: '150' }])
      expect(said(s[4])).toBe("What's the balance on the card?")
      expect(said(s[5])).toBe("What's the interest rate on the card?")
      expect(said(s[6])).toBe('What do you pay on the card a month?')
      expect(facts(s[7]).debt).toEqual({ kind: 'card', balance: 4200, aprPct: 24, payment: 150 })
    }
    const y = await run('money', [{ text: '5000' }, { text: '1500' }, { text: 'yes' }])
    expect(said(y[3])).toBe("What's the balance on it?")
    expect(y[3].chips).toEqual([])
  })

  it('with take-home typed (no salary), the card still shows the match as a formula', async () => {
    const s = await run('money', [{ chip: 'take_home' }, { text: '8561' }, { text: '2000' }, { chip: 'none' }, { chip: 'known' }, { text: '100% up to 5%' }, { chip: 'keep' }])
    const card = s[7].messages.find((m) => m.planCard)!.planCard!
    expect(card.known).toContainEqual({ label: '401(k) match', value: '100% up to 5%' })
  })
})

describe('startup flow', () => {
  const field = (value: number) => ({ value, confidence: 0.9, quote: 'q' })
  const letter = {
    parsed: {
      baseSalaryAnnual: field(130_000), equityGrantShares: field(20_000), equityStrikePrice: field(1.1),
      equityVestYears: field(4), equityCliffMonths: field(12), equityType: { value: 'iso' as const, confidence: 0.9, quote: 'q' },
    },
  }

  it('reads grants and prices the way people type them', () => {
    expect(parseGrant('20,000 at $1.10')).toEqual({ shares: 20_000, strike: 1.1, rsu: false })
    expect(parseGrant('20k options, strike 1.10')).toEqual({ shares: 20_000, strike: 1.1, rsu: false })
    expect(parseGrant('20000 options vesting over 4 years at $1.10')).toEqual({ shares: 20_000, strike: 1.1, rsu: false })
    expect(parseGrant('20000 at 2')).toEqual({ shares: 20_000, strike: 2, rsu: false })
    expect(parseGrant('5,000 RSUs')).toEqual({ shares: 5_000, strike: undefined, rsu: true })
    expect(parseGrant('15000 options')).toEqual({ shares: 15_000, strike: undefined, rsu: false })
    expect(parseDecimal('$4.40 a share')).toBeCloseTo(4.4)
    expect(parseDecimal('20 million')).toBe(20_000_000)
    expect(parseDecimal('20m')).toBe(20_000_000)
    expect(parseDecimal('$88,000')).toBe(88_000)
  })

  it('typed: base pay, the grant, the payoff by S3, ownership, the break-even and the ending, with the spec\'s numbers', async () => {
    const s = await run('startup', [{ text: '130000' }, { text: '20,000 at $1.10' }, { text: '$4.40' }, { text: '20 million' }, { chip: 'yes' }, { text: '150000' }, { chip: 'none' }])
    expect(s[0].chips.map((c) => c.value)).toContain('__upload__')
    expect(said(s[1])).toContain('How many options or shares')
    const payoff = s[3].messages.find((m) => m.turn === 'S3')!
    expect(payoff.figure).toBe('About $0')
    expect(payoff.text).toContain('look like $88,000')
    expect(payoff.math).toContainEqual({ label: 'To buy all 20,000 shares', value: '$22,000' })
    expect(s[3].events.map((e) => e.name)).toContain('ribbit_win_shown')
    // The app ask right after the payoff, aimed at the cost to buy; S4 still follows.
    const check = s[3].messages.find((m) => m.appAsk)!
    expect(check.appAsk).toEqual({ label: 'Build my savings plan', why: 'shares_savings', note: 'Free in WeLeap. Built on your real paychecks and spending.' })
    expect(check.text).toBe("Buying them all costs $22,000, about $5,500 for each year that vests. Want a savings plan that makes room for it, built on what you actually earn and spend?")
    expect(s[3].state.turn).toBe('S4')
    expect(s[3].events).toContainEqual({ name: 'ribbit_spending_check_shown', props: { turn: 'S3' } })
    expect(s.slice(4).flatMap((x) => x.messages).filter((m) => m.appAsk?.why === 'shares_savings')).toHaveLength(0)
    expect(s[4].messages[0].figure).toBe('0.10%')
    expect(said(s[4])).toContain('about 0.06%')
    const be = s[6].messages.find((m) => m.turn === 'S5')!
    expect(be.figure).toBe('About $159M')
    expect(be.text).toContain('1.8 times its last valuation')
    // Benefits before the ending: the offer chat's 401k question, with its benefits-guide upload.
    expect(s[6].state.turn).toBe('O4')
    expect(s[6].chips.map((c) => c.value)).toContain('__upload_benefits__')
    expect(s[7].state.turn).toBe('S8')
    expect(said(s[7])).toContain('No match, so nothing to collect there.')
    // Everything was known, so the only question for the recruiter is the exercise window.
    expect(s[7].messages.find((m) => m.questions)!.questions!.map((q) => q.key)).toEqual(['window'])
    const card = s[7].messages.find((m) => m.planCard)!
    expect(card.planCard!.known).toContainEqual({ label: 'Share of the company', value: '0.10%' })
    // Every startup figure rides on the offer payload, for typed questions.
    const plan = startupPlanData(facts(s[7]))!
    expect(plan.salary).toBe(130_000)
    expect((plan.figures as Record<string, unknown>).startup).toMatchObject({
      grantShares: 20_000, strike: 1.1, pricePerShare: 4.4, valueAtLastRound: 88_000, costToBuyAllShares: 22_000,
      sharesOutstanding: 20_000_000, lastValuation: 88_000_000, otherOfferSalary: 150_000, futureRoundsAssumed: 2, dilutionPerRoundPct: 20,
    })
    expect((plan.figures as Record<string, Record<string, number>>).startup).toMatchObject({ breakEvenSalePrice: 159_375_000, ownershipPct: 0.1, ownershipAfterFutureRoundsPct: 0.064 })
  })

  it('an uploaded letter is read back, skips the typed grant and goes straight to the price', async () => {
    const s = await run('startup', [{ letter }, { text: '$4.40 a share' }])
    const back = s[1].messages[0]
    expect(back.math).toContainEqual({ label: 'Grant', value: '20,000 ISOs' })
    expect(back.math).toContainEqual({ label: 'Strike price', value: '$1.10' })
    expect(back.math).toContainEqual({ label: 'Vesting', value: '4 years, 1-year cliff' })
    expect(s[1].state.turn).toBe('S3')
    expect(s[1].chips.map((c) => c.value)).toContain('fix')
    expect(s[1].events.map((e) => e.name)).toContain('ribbit_letter_read')
    expect(facts(s[1]).salary).toBe(130_000)
    expect(s[2].messages.find((m) => m.turn === 'S3')!.figure).toBe('About $0')
  })

  it("a letter that can't be read keeps the question open, with a reason and no guess", async () => {
    const s = await run('startup', [{ letter: { failed: 'too_large' } }])
    expect(said(s[1])).toContain('over 4MB')
    expect(s[1].state.turn).toBe('S1')
    expect(s[1].chips.map((c) => c.value)).toContain('__upload__')
  })

  it("the recruiter's dollar figure becomes a price per share; not knowing the shares goes to the 401k, then the certain costs", async () => {
    const s = await run('startup', [{ text: '130k' }, { text: '20000 at 1.10' }, { chip: 'dollar' }, { text: '$88,000' }, { chip: 'unknown' }, { text: '100% up to 4%' }])
    expect(facts(s[4]).pricePerShare).toBeCloseTo(4.4)
    expect(said(s[5])).toContain("I've put it on your list of questions for the recruiter.")
    expect(s[5].state.turn).toBe('O4')
    const certain = s[6].messages.find((m) => m.turn === 'S6')!
    expect(certain.math).toContainEqual({ label: 'Nothing vests until', value: 'month 12' })
    expect(certain.math).toContainEqual({ label: 'If you leave', value: 'usually 90 days to buy' })
    expect(s[6].state.turn).toBe('S8')
    // A known match: what the pay and match come to, on the card too; no offer-only "What should I put in".
    expect(s[6].messages[0].text).toContain('With that match, the offer is worth')
    expect(s[6].chips).toEqual([])
    expect(s[6].messages.find((m) => m.planCard)!.planCard!.known.map((r) => r.label)).toContain('Pay and match')
    expect(s[6].messages.find((m) => m.questions)!.questions!.map((q) => q.key)).toEqual(['shares', 'window'])
  })

  it("every \"I don't know\" goes on the recruiter list, said when it comes up, listed and copyable at the end (Vinod's run)", async () => {
    const noStrike = { parsed: { baseSalaryAnnual: field(200_000), equityGrantShares: field(2_132), equityVestYears: field(4), equityCliffMonths: field(12) } }
    const s = await run('startup', [{ letter: noStrike }, { chip: 'unknown' }, { chip: 'dollar' }, { text: '80000' }, { chip: 'unknown' }, { chip: 'unknown' }])
    expect(s[1].state.turn).toBe('S2_strike')
    expect(s[2].messages[0].text).toBe("No problem. I've put it on your list of questions for the recruiter.")
    expect(said(s[5])).toContain("I've put it on your list")
    expect(s[5].state.turn).toBe('O4')
    expect(said(s[6])).toContain("I've put it on your list")
    const list = s[6].messages.find((m) => m.questions)!
    expect(list.turn).toBe('S7')
    expect(list.questions!.map((q) => q.title)).toEqual([
      "What's the strike price on my options?",
      'How many fully diluted shares are outstanding?',
      'If I leave, how long do I have to buy my vested options?',
      'Is there a 401k match, and when does it vest?',
    ])
    expect(s[6].events).toContainEqual({ name: 'ribbit_recruiter_questions_shown', props: { turn: 'S7', count: 4, keys: 'strike,shares,window,match' } })
    // The list goes to the text thread with the rest of the figures.
    expect(((startupPlanData(facts(s[6]))!.figures as Record<string, Record<string, unknown>>).startup.recruiterQuestions as string[])).toHaveLength(4)
    // Not knowing the last round's price goes on the list too.
    const p = await run('startup', [{ text: '130000' }, { text: '20,000 at $1.10' }, { chip: 'unknown' }])
    expect(said(p[3])).toContain("I've put it on your list")
    expect(facts(p[3]).recruiterAsks).toEqual(['price'])
  })

  it('a benefits guide uploaded in a startup thread goes to the ending', async () => {
    const s = await run('startup', [{ text: '130000' }, { text: '20,000 at $1.10' }, { text: '$4.40' }, { chip: 'unknown' }, { benefits: { parsed: { matchRatePct: field(50), matchUpToPct: field(6) } } }])
    expect(s[4].state.turn).toBe('O4')
    expect(s[5].messages[0].math).toContainEqual({ label: '401k match', value: '50% up to 6% of salary' })
    expect(s[5].state.turn).toBe('S8')
  })

  it('no other offer: payouts at the last valuation and above', async () => {
    const s = await run('startup', [{ text: '130000' }, { text: '20,000 at $1.10' }, { text: '4.40' }, { text: '20000000' }, { chip: 'no' }])
    const sc = s[5].messages.find((m) => m.turn === 'S5')!
    expect(sc.math).toEqual([
      { label: 'If it sells for $88M', value: 'about $34,000' },
      { label: 'If it sells for $264M', value: 'about $147,000' },
      { label: 'If it sells for $880M', value: 'about $541,000' },
    ])
  })

  it('a strike missing from the grant is asked; RSUs have no strike and no cost to buy', async () => {
    const a = await run('startup', [{ text: '130000' }, { text: '20000 options' }, { chip: 'unknown' }, { text: '4.40' }])
    expect(said(a[2])).toContain("What's the strike price?")
    expect(a[4].messages.find((m) => m.turn === 'S3')!.text).toContain('The strike is on your list for the recruiter.')
    const r = await run('startup', [{ text: '130000' }, { text: '5000 RSUs' }, { text: '$10' }])
    expect(r[3].messages.find((m) => m.turn === 'S3')!.text).toContain('RSUs come to $50,000')
    // No cost to name, so no app ask after the payoff: not for RSUs, not for an unknown strike.
    expect(r[3].messages.some((m) => m.appAsk)).toBe(false)
    expect(a[4].messages.some((m) => m.appAsk)).toBe(false)
  })

  it('the offer flow\'s Equity chip asks public or startup; startup moves to the grant with the pay kept', async () => {
    const s = await run('offer', [{ text: '130000' }, { chip: 'Austin' }, { chip: 'equity' }, { chip: 'startup' }])
    expect(said(s[3])).toBe('Public company stock or startup options?')
    expect(s[4].state.flow).toBe('startup')
    expect(s[4].state.turn).toBe('S2')
    expect(facts(s[4]).salary).toBe(130_000)
    expect(s[4].events.map((e) => e.name)).toContain('ribbit_startup_branch')
    const pub = await run('offer', [{ text: '130000' }, { chip: 'Austin' }, { chip: 'equity' }, { chip: 'public' }, { text: '20000' }])
    expect(facts(pub[5]).rsuAnnual).toBe(20_000)
  })

  it("typed at the picker, it opens; its chip is the offer's (O3), not the picker's", async () => {
    expect(start(null).chips.map((c) => c.value)).toEqual(['offer', 'rent', 'paycheck', 'money'])
    const s = await run(null, [{ text: 'my startup offer' }])
    expect(s[1].state.flow).toBe('startup')
    expect(s[1].state.turn).toBe('S1')
  })
})

describe('move-in score (rent, after the debt answer)', () => {
  it("scores the spec's worked example: 21 + 30 + 0 = 51, gap move-in cash", () => {
    expect(moveInScore(2_000, 3_900, 150, 4_534)).toMatchObject({ moveIn: 21, debt: 30, cushion: 0, total: 51, gap: 'move_in_cash' })
  })

  it('debt and cushion thresholds; the gap is move-in cash when short, else the part furthest below its maximum', () => {
    // Covered move-in; debt 20% of take-home = 10, cushion under a month = 10: a tie goes to debt.
    expect(moveInScore(7_000, 3_000, 900, 4_500)).toMatchObject({ moveIn: 40, debt: 10, cushion: 10, gap: 'debt' })
    expect(moveInScore(7_000, 3_000, 0, 4_500)).toMatchObject({ debt: 30, cushion: 10, gap: 'cushion' })
    expect(moveInScore(7_000, 3_000, 225, 4_500)).toMatchObject({ debt: 30 }) // exactly 5%
    expect(moveInScore(7_000, 3_000, 675, 4_500)).toMatchObject({ debt: 20 }) // exactly 15%
    expect(moveInScore(7_000, 3_000, 1_200, 4_500)).toMatchObject({ debt: 0 }) // over 25%
    expect(moveInScore(9_000, 3_000, 0, 4_000)).toMatchObject({ cushion: 20 }) // 1.5 months
    expect(moveInScore(20_000, 3_000, 0, 4_000)).toMatchObject({ moveIn: 40, debt: 30, cushion: 30, total: 100, gap: 'cushion' })
    // Short of the move-in cash, that is the gap even when debt is heavier.
    expect(moveInScore(500, 3_000, 1_200, 4_500)).toMatchObject({ moveIn: 7, debt: 0, gap: 'move_in_cash' })
  })

  it('offered as one of two chips after the debt answer; one tap on savings gives the score, card and gap button', async () => {
    const base: Reply[] = [{ text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { chip: 'yes' }, { text: '300' }]
    const s = await run('rent', [...base, { chip: 'score' }, { chip: 'saved_1k_3k' }])
    // The offer: after the range with debt, before the pick; not forced.
    expect(s[5].state.turn).toBe('R3_score')
    expect(said(s[5])).toContain(SCORE_OFFER_TEXT)
    expect(s[5].chips.map((c) => c.label)).toEqual(['Get my move-in score', 'Pick my rent'])
    expect(s[5].events.map((e) => e.name)).toContain('ribbit_score_offered')
    expect(s[5].messages.some((m) => m.appAsk)).toBe(false)
    // The one question: four chips, no typing.
    expect(said(s[6])).toBe('How much do you have set aside for the move?')
    expect(s[6].chips.map((c) => c.label)).toEqual(['Under $1,000', '$1,000 to $3,000', '$3,000 to $6,000', 'More than $6,000'])
    expect(s[6].events.map((e) => e.name)).toContain('ribbit_score_started')
    // The score: move-in cash from the top of the range (calculateUpfrontCash), savings at the band's middle.
    const f = facts(s[7])
    const up = calculateUpfrontCash(f.range!, f.takeHomeMonthly!)
    const want = moveInScore(2_000, up.high, 300, f.takeHomeMonthly!)
    const result = s[7].messages[0]
    expect(result.figure).toBe(`${want.total} / 100`)
    expect(result.figureLabel).toBe('Move-in score')
    expect(result.fine).toBe(SCORE_FINE)
    expect(result.text).toContain(`Move-in cash is the gap: about $${up.high.toLocaleString('en-US')} before the keys, and you have about $2,000.`)
    // The plan card moves up with it: the checklist in place of the locked rows, one gap button.
    const card = s[7].messages[1]
    expect(card.text).toBe(SCORE_CARD_TEXT)
    expect(card.planCard!.title).toBe('Your move plan')
    expect(card.planCard!.steps!.filter((x) => x.done).map((x) => x.label)).toEqual(['Rent range', 'Take-home after tax', 'Move-in score'])
    expect(card.planCard!.steps!.filter((x) => !x.done).map((x) => x.label)).toEqual(['A plan for your move-in cash', 'Checked against your real spending'])
    expect(card.planCard!.locked).toEqual([])
    expect(card.appAsk).toEqual(expect.objectContaining({ label: GAP_BUTTON.move_in_cash, why: 'score_gap', gap: 'move_in_cash' }))
    expect(s[7].messages.filter((m) => m.appAsk)).toHaveLength(1)
    expect(s[7].chips.map((c) => c.value)).toEqual(['pick', '__math__'])
    const shown = s[7].events.find((e) => e.name === 'ribbit_score_shown')!
    expect(shown.props).toMatchObject({ score: want.total, gap: 'move_in_cash', move_in_cash: want.moveIn, debt: want.debt, cushion: want.cushion })
    expect(s[7].events.map((e) => e.name)).toContain('ribbit_plan_card_shown')
    expect(s[7].state.invited).toBe(true)
  })

  it('the math shows the three parts and their thresholds; then the pick goes on as before', async () => {
    const base: Reply[] = [{ text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { chip: 'none' }, { chip: 'score' }, { chip: 'saved_over_6k' }]
    const s = await run('rent', [...base, { chip: '__math__' }, { chip: 'pick' }, { chip: 'low' }])
    const rows = s[7].messages[0].math!
    expect(rows.map((r) => r.label)).toEqual([
      'Set aside (the middle of More than $6,000)',
      'Move-in cash, estimated from the top of your range',
      expect.stringMatching(/^Move-in cash: \$7,000 of \$[\d,]+, × 40, at most 40$/),
      expect.stringMatching(/^Debt payments, 0% of take-home \(up to 5% = 30, 15% = 20, 25% = 10, more = 0\)$/),
      expect.stringMatching(/^Cushion after the move, .+ of take-home \(none = 0, under a month = 10, 1 to 3 = 20, more = 30\)$/),
      'Move-in score',
    ])
    expect(rows[5].value).toBe(`${facts(s[6]).score!.total} / 100`)
    expect(s[7].chips.map((c) => c.value)).toEqual(['pick'])
    expect(s[8].state.turn).toBe('R4')
    expect(facts(s[9]).pick).toBe(facts(s[9]).range!.low)
  })

  it('"Pick my rent" skips it; a typed amount picks a band or a rent', async () => {
    const skip = await run('rent', [{ text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { chip: 'none' }, { chip: 'pick' }])
    expect(skip[5].state.turn).toBe('R4')
    expect(skip[5].events.map((e) => e.name)).not.toContain('ribbit_score_started')
    const typedSaved = await run('rent', [{ text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { chip: 'none' }, { chip: 'score' }, { text: '2500' }])
    expect(facts(typedSaved[6]).score).toMatchObject({ saved: 2_000, savedBand: 'saved_1k_3k' })
    const typedRent = await run('rent', [{ text: '80000' }, { chip: 'Austin' }, { chip: 'no' }, { chip: 'none' }, { text: '1500' }])
    expect(facts(typedRent[5]).pick).toBe(1_500)
  })

  it('names one gap in plain words: no grades, shame words or long dashes', () => {
    const cases = [moveInScore(500, 3_000, 0, 4_500), moveInScore(7_000, 3_000, 900, 4_500), moveInScore(7_000, 3_000, 0, 4_500), moveInScore(20_000, 3_000, 0, 4_000)]
    expect(new Set(cases.map((c) => c.gap))).toEqual(new Set(['move_in_cash', 'debt', 'cushion']))
    for (const text of [SCORE_OFFER_TEXT, SCORE_CARD_TEXT, SCORE_FINE, ...Object.values(GAP_BUTTON)]) {
      expect(text).not.toMatch(/\bbad\b|behind|can't afford|—/i)
    }
  })
})

describe('ribbit_app_ask_shown: one event per app button shown', () => {
  it('fires with the turn and the ask, once, on the turn that shows the button', async () => {
    const s = await run('rent', [{ text: '80000' }, { chip: 'Austin' }, { chip: 'yes' }, { text: '300' }, { chip: 'score' }, { chip: 'saved_1k_3k' }])
    const shown = (step: Step) => step.events.filter((e) => e.name === 'ribbit_app_ask_shown')
    // The range with the spending check: the turn that shows it sends exactly that one.
    const withCheck = s.findIndex((step) => step.messages.some((m) => m.appAsk?.why === 'spending_check'))
    expect(withCheck).toBeGreaterThan(0)
    expect(shown(s[withCheck])).toEqual([{ name: 'ribbit_app_ask_shown', props: expect.objectContaining({ why: 'spending_check' }) }])
    // The score's gap button carries the gap.
    expect(shown(s[6])).toEqual([{ name: 'ribbit_app_ask_shown', props: expect.objectContaining({ why: 'score_gap', gap: 'move_in_cash' }) }])
    // Turns without a button send none.
    expect(shown(s[5])).toEqual([])
    // As many as buttons shown, never more.
    for (const step of s.slice(1)) expect(shown(step).length).toBe(step.messages.filter((m) => m.appAsk).length)
  })
})

describe('the rent test arms (Nov 12): control, B (check a place), C (the move plan behind an account)', () => {
  async function runArm(arm: RentArm | undefined, replies: Reply[], s: ChatServices = svc()): Promise<Step[]> {
    const first = start('rent')
    const steps: Step[] = [{ ...first, state: { ...first.state, rentArm: arm } }]
    for (const r of replies) steps.push(await reply(steps[steps.length - 1].state, r, s))
    return steps
  }
  const asks = (step: Step) => step.messages.filter((m) => m.appAsk).map((m) => m.appAsk!)
  const named = (step: Step, name: string) => step.events.filter((e) => e.name === name)

  it('assigns every new thread control (B, C, D, E and F retired), and keeps an arm through every turn', async () => {
    expect([0, 0.33, 0.5, 0.9999].map((r) => assignRentArm(() => r))).toEqual(['control', 'control', 'control', 'control'])
    const n = { control: 0, b: 0, c: 0, d: 0, e: 0, f: 0 }
    for (let i = 0; i < 300; i++) n[assignRentArm()]++
    expect(n.control).toBe(300)
    const s = await runArm('b', [{ text: '71500' }, { chip: 'looking' }, { chip: 'Austin' }, { chip: 'no' }])
    for (const step of s) expect(step.state.rentArm).toBe('b')
  })

  it('control, and a thread with no arm, is the chat as it was: the range, the spending check, "Which city?"', async () => {
    for (const arm of ['control', undefined] as const) {
      const s = await runArm(arm, [{ text: '71500' }])
      expect(s[1].state.turn).toBe('R2')
      expect(asks(s[1]).map((a) => a.why)).toEqual(['spending_check'])
      expect(s[1].messages[s[1].messages.length - 1].text).toBe('Which city?')
    }
  })

  it('all three show the same range first', async () => {
    const first = await Promise.all((['control', 'b', 'c'] as const).map(async (arm) => (await runArm(arm, [{ text: '71500' }]))[1].messages[0]))
    // Control's range carries "How I got this" (Nov 29); B's and C's ask their own next step.
    const { mathLink, ...range } = first[0]
    expect(mathLink).toBe(true)
    expect(first[1]).toEqual(range)
    expect(first[2]).toEqual(range)
    expect(first[0].figureLabel).toBe('Rent that fits')
  })

  it('C: the move plan, locked behind a free account, with the one ask and no free middle', async () => {
    const s = await runArm('c', [{ text: '71500' }])
    const f = facts(s[1])
    expect(s[1].state.turn).toBe('R2c')
    expect(s[1].state.invited).toBe(true)
    const plan = s[1].messages[1]
    expect(plan.text).toBe(MOVE_PLAN_TEXT)
    expect(plan.planCard).toEqual({
      title: 'Your move plan', lockedTitle: 'Unlocks with a free account', locked: MOVE_PLAN_LOCKED,
      known: [{ label: 'Take-home', value: `$${Math.round(f.takeHomeMonthly!).toLocaleString('en-US')}/mo` }, { label: 'Rent that fits', value: `$${f.range!.low.toLocaleString('en-US')}–$${f.range!.high.toLocaleString('en-US')}/mo` }],
    })
    expect(asks(s[1])).toEqual([{ label: 'Create a free account to see it', why: 'move_plan', note: MOVE_PLAN_NOTE }])
    // The link carries the move-in cash the locked row names.
    const up = calculateUpfrontCash(f.range!, f.takeHomeMonthly!)
    expect(f.upfront).toEqual({ low: up.low, high: up.high })
    expect(ribbitPlanParams(f, 'rent', 'move_plan', 't', 'c')).toMatchObject({ why: 'move_plan', arm: 'c', upfront: String(up.high), rent_low: String(f.range!.low) })
    expect(ribbitPlanParams(f, 'offer', 'move_plan', 't', 'c').arm).toBeUndefined()
    expect(named(s[1], 'ribbit_app_ask_shown')).toEqual([{ name: 'ribbit_app_ask_shown', props: { turn: 'R2', why: 'move_plan' } }])
    expect(named(s[1], 'ribbit_win_shown')).toHaveLength(1)
    expect(s[1].chips.map((c) => c.value)).toEqual(['range_only', '__math__'])
    // "Just the range" ends politely; the button stays up in the thread, and typing still reaches Ribbit.
    const done = await reply(s[1].state, { chip: 'range_only' }, svc())
    expect(done.state.turn).toBe('R2c_done')
    expect(said(done)).toBe(`Sure. ${f.range!.formatted} is yours either way. The button is there if you want the rest.`)
    expect(done.chips).toEqual([])
    expect(named(done, 'ribbit_move_plan_declined')).toHaveLength(1)
    expect(said(await reply(done.state, { text: 'Austin' }, svc()))).toBe('answer to: Austin')
    expect(said(await reply(s[1].state, { text: 'no thanks' }, svc()))).toMatch(/^Sure\./)
  })

  it('B: a place\'s rent gets its move-in cash, what\'s left and a score; a second goes side by side', async () => {
    const s = await runArm('b', [{ text: '71500' }, { chip: 'type_rent' }, { text: '$1,450, a 1-bed in East Austin' }, { chip: 'saved_1k_3k' }, { text: '1300 2-bed with a roommate in Mueller' }])
    // The prompt in place of the spending check: no button yet.
    expect(s[1].state.turn).toBe('R2b')
    expect(said(s[1])).toContain(PLACE_PROMPT_TEXT)
    expect(asks(s[1])).toEqual([])
    expect(s[1].chips.map((c) => c.label)).toEqual(['Type a rent', 'Still looking', 'Show me the math'])
    expect(s[1].chips[0].opensKeyboard).toBe(true)
    expect(said(s[2])).toBe("What's the monthly rent?")
    // Savings are asked once, so the score is honest.
    expect(s[3].state.turn).toBe('R2b_saved')
    expect(said(s[3])).toBe('Got it, $1,450. One question so I can score it: how much do you have set aside for the move?')
    const f = facts(s[4])
    const moveIn = calculateUpfrontCash({ ...f.range!, low: 1_450, high: 1_450 }, f.takeHomeMonthly!).high
    const score = moveInScore(2_000, moveIn, 0, f.takeHomeMonthly!)
    const card = s[4].messages[0]
    expect(card.figure).toBe(`${score.total} / 100`)
    expect(card.planCard).toEqual({
      title: '1-bed in East Austin', badge: '$1,450/mo', locked: [],
      known: [
        { label: 'Cash before you move', value: `$${moveIn.toLocaleString('en-US')}` },
        { label: 'Left each month after rent', value: `$${Math.round(f.takeHomeMonthly! - 1_450).toLocaleString('en-US')}` },
        { label: 'Rent as a share of take-home', value: `${Math.round((1_450 / f.takeHomeMonthly!) * 100)}%` },
      ],
    })
    // A quiet save under the first card, since most check one place at most.
    expect(asks(s[4])).toEqual([{ label: 'Save this place', why: 'place_check', quiet: true }])
    expect(facts(s[4])).toMatchObject({ pick: 1_450, upfront: { low: moveIn, high: moveIn } })
    expect(named(s[4], 'ribbit_app_ask_shown')).toEqual([{ name: 'ribbit_app_ask_shown', props: { turn: 'R2b', why: 'place_check' } }])
    expect(s[4].messages[1].text).toBe(PLACE_ANOTHER_TEXT)
    expect(s[4].chips.map((c) => c.value)).toEqual(['another', 'the_one'])
    expect(named(s[4], 'ribbit_place_checked')[0].props).toMatchObject({ n: 1, rent: 1_450, score: score.total, saved_band: 'saved_1k_3k' })
    // The second place: no savings question again, the two side by side, the ask at the better one.
    const both = s[5]
    expect(both.messages[0].places?.map((p) => [p.short, p.rent])).toEqual([['East Austin', 1_450], ['Mueller', 1_300]])
    expect(both.messages[0].text).toMatch(/^Mueller leaves you \$150 more a month and needs \$\d+ less to move in\.$/)
    expect(asks(both)).toEqual([{ label: 'Save my plan at $1,300', why: 'place_check', note: PLACE_ASK_NOTE }])
    expect(facts(both)).toMatchObject({ pick: 1_300 })
    expect(both.chips).toEqual([{ label: 'Save East Austin instead', value: 'pick_0' }, { label: 'Add another place', value: 'another', opensKeyboard: true }])
    expect(named(both, 'ribbit_app_ask_shown')).toEqual([{ name: 'ribbit_app_ask_shown', props: { turn: 'R2b', why: 'place_check' } }])
    // Choosing the other place moves the ask (and the plan's rent) to it.
    const other = await reply(both.state, { chip: 'pick_0' }, svc())
    expect(asks(other)[0].label).toBe('Save my plan at $1,450')
    // The link carries the arm and the rents checked, never the names typed.
    const link = ribbitPlanParams(facts(other), 'rent', 'place_check', 't', 'b')
    expect(link).toMatchObject({ why: 'place_check', rent: '1450', arm: 'b', places: '1450,1300' })
    expect(Object.values(link).join(' ')).not.toMatch(/Austin|Mueller/)
  })

  it('B: "That\'s the one" saves the one place; "Still looking" goes on as the control does', async () => {
    const one = await runArm('b', [{ text: '71500' }, { text: '1400' }, { chip: 'saved_3k_6k' }, { chip: 'the_one' }])
    expect(asks(one[4])).toEqual([{ label: 'Save my plan at $1,400', why: 'place_check', note: PLACE_ASK_NOTE }])
    expect(said(one[4])).toBe("Save it and I'll build your month around $1,400: needs, wants and savings.")
    expect(one[3].messages[0].planCard?.title).toBe('Place 1')
    const looking = await runArm('b', [{ text: '71500' }, { chip: 'looking' }, { chip: 'Austin' }])
    expect(said(looking[2])).toBe('No problem. Which city?')
    expect(looking[2].state.turn).toBe('R2')
    expect(looking[3].state.turn).toMatch(/^R3/)
    // A city typed at the prompt is the next question answered.
    expect((await runArm('b', [{ text: '71500' }, { text: 'Austin' }]))[2].state.turn).toMatch(/^R3/)
  })

  it('B: words that are not a rent go to Ribbit, and three places is the most', async () => {
    const s = await runArm('b', [{ text: '71500' }, { text: 'what about utilities?' }])
    expect(said(s[2])).toBe('answer to: what about utilities?')
    const three = await runArm('b', [{ text: '71500' }, { text: '1400' }, { chip: 'saved_3k_6k' }, { text: '1500' }, { text: '1300' }, { text: '1200' }])
    expect(facts(three[5]).places).toHaveLength(3)
    expect(three[5].chips.map((c) => c.value)).toEqual(['pick_0', 'pick_1'])
    expect(said(three[6])).toBe('I can line up 3 places at a time. Start over to check a new set.')
  })

  it('names a place from the words around its rent', () => {
    expect(placeName('$1,450, a 1-bed in East Austin', 1)).toEqual({ name: '1-bed in East Austin', short: 'East Austin' })
    expect(placeName('1300 2-bed with a roommate in Mueller', 2)).toEqual({ name: '2-bed with a roommate in Mueller', short: 'Mueller' })
    expect(placeName('$1,600/mo', 2)).toEqual({ name: 'Place 2', short: 'Place 2' })
    expect(placeName('the loft is 1600 a month', 1)).toEqual({ name: 'The loft', short: 'The loft' })
  })

  it('no em dashes in the arms\' words', () => {
    for (const line of [PLACE_PROMPT_TEXT, PLACE_ANOTHER_TEXT, PLACE_ASK_NOTE, MOVE_PLAN_TEXT, MOVE_PLAN_NOTE, ...MOVE_PLAN_LOCKED]) expect(line).not.toMatch(/\u2014/)
  })
})

describe('rent intent and a reopened chat (Nov 23)', () => {
  const named = (step: Step, name: string) => step.events.filter((e) => e.name === name)
  const asks = (step: Step) => step.messages.filter((m) => m.appAsk).map((m) => m.appAsk!)

  it('"What\'s this for?" sits under the range answer\'s button, shown once, and the city question keeps its chips', async () => {
    const s = await run('rent', [{ text: '71500' }, { chip: 'NYC' }])
    const withIntent = s[1].messages.filter((m) => m.intent)
    expect(withIntent).toHaveLength(1)
    expect(withIntent[0].appAsk?.why).toBe('spending_check')
    expect(withIntent[0].turn).toBe('R2')
    expect(named(s[1], 'ribbit_intent_shown')).toEqual([{ name: 'ribbit_intent_shown', props: { turn: 'R2' } }])
    expect(s[1].chips.map((c) => c.value)).toContain('NYC')
    expect(INTENTS.map((o) => o.label)).toEqual(['Signing a lease soon', 'Comparing places', 'Moving for a new job', 'Just curious'])
    // Later turns don't ask again.
    expect(named(s[2], 'ribbit_intent_shown')).toEqual([])
    expect(s[2].messages.some((m) => m.intent)).toBe(false)
  })

  it('"Check a place" checks rents against the range with no savings question, then asks as B does', async () => {
    const s = await run('rent', [{ text: '71500' }, { chip: 'NYC' }, { chip: CHECK_PLACE_CHIP }, { text: '$1,450, a 1-bed in East Austin' }, { chip: 'another' }, { text: '1300 2-bed in Mueller' }, { chip: 'the_one' }])
    expect(s[3].state.turn).toBe('R2b')
    expect(said(s[3])).toBe("What's the monthly rent?")
    expect(s[3].input).toBe('money')
    const first = s[4]
    const f = facts(first)
    const moveIn = calculateUpfrontCash({ ...f.range!, low: 1_450, high: 1_450 }, f.takeHomeMonthly!).high
    expect(first.state.turn).toBe('R2b_more')
    expect(first.messages[0].figure).toBeUndefined()
    expect(first.messages[0].planCard?.known[0]).toEqual({ label: 'Cash before you move', value: `$${moveIn.toLocaleString('en-US')}` })
    expect(first.messages[1].text).toBe(PLACE_NEXT_TEXT)
    expect(first.chips.map((c) => c.value)).toEqual(['another', 'the_one'])
    expect(named(first, 'ribbit_place_checked')[0].props).toMatchObject({ n: 1, rent: 1_450, source: 'intent' })
    expect(said(s[5])).toBe("What's the next place's rent?")
    expect(named(s[6], 'ribbit_place_checked')[0].props).toMatchObject({ n: 2, rent: 1_300, source: 'intent' })
    expect(s[6].messages[0].planCard?.title).toBe('2-bed in Mueller')
    expect(asks(s[7])).toEqual([{ label: 'Save my plan at $1,300', why: 'place_check', note: PLACE_ASK_NOTE }])
    expect(s[7].chips[0]).toEqual({ label: 'Save East Austin instead', value: 'pick_0' })
  })

  it('the offer\'s city step too: only cities to tap, and the math is the take-home\'s link', async () => {
    const s = await run('offer', [{ text: '130000' }, { chip: '__math__' }])
    expect(s[1].state.turn).toBe('O2')
    expect(s[1].chips.map((c) => c.value)).not.toContain('__math__')
    expect(s[1].messages[0].mathLink).toBe(true)
    expect(s[2].messages[0].math?.some((r) => r.label === 'Take-home a month')).toBe(true)
    expect(s[2].chips).toEqual(s[1].chips)
  })

  it('the range step: "Which city?" has only cities to tap, and the math is the range\'s link', async () => {
    const s = await run('rent', [{ text: '71500' }, { chip: '__math__' }])
    expect(s[1].state.turn).toBe('R2')
    expect(s[1].chips.map((c) => c.value)).not.toContain('__math__')
    expect(s[1].messages[0].mathLink).toBe(true)
    expect(s[2].messages[0].math?.at(-1)?.label).toMatch(/Rent that fits/)
    expect(s[2].chips).toEqual(s[1].chips)
  })

  it('"Check a place" does nothing special before there is a range', async () => {
    const s = await run('rent', [{ chip: CHECK_PLACE_CHIP }])
    expect(s[1].state.turn).toBe('R1')
  })

  it('a nudge for every pick: "Check a place" for comparing, a card button for the other three', () => {
    expect(Object.keys(INTENT_NUDGE).sort()).toEqual(['comparing', 'curious', 'lease_soon', 'new_job'])
    expect(Object.entries(INTENT_NUDGE).filter(([, n]) => n.place).map(([k]) => k)).toEqual(['comparing'])
    expect(INTENT_NUDGE.comparing.payoff).toBeUndefined()
    expect(INTENT_NUDGE.curious.payoff).toBe('See when I could retire')
    expect(INTENT_NUDGE.lease_soon.payoff).toBe('See your move-in costs')
    expect(INTENT_NUDGE.new_job.payoff).toBe('See your move-in costs')
    for (const n of Object.values(INTENT_NUDGE)) expect(`${n.text} ${n.payoff ?? ''}`).not.toMatch(/\u2014|Leap|Ribbit/)
  })

  it('"Check a place" under Comparing places runs the same check, sourced to the pick, and the pick rides the link', async () => {
    const s = await run('rent', [{ text: '71500' }, { chip: 'NYC' }, { chip: CHECK_PLACE_CHIP }, { text: '1450' }])
    expect(s[3].state.turn).toBe('R2b')
    expect(said(s[3])).toBe("What's the monthly rent?")
    expect(facts(s[4]).placeFrom).toBe('intent')
    expect(s[4].messages[1].text).toBe(PLACE_NEXT_TEXT)
    expect(named(s[4], 'ribbit_place_checked')[0].props).toMatchObject({ n: 1, rent: 1_450, source: 'intent' })
    expect(ribbitPlanParams({ ...facts(s[4]), intent: 'comparing' }, 'rent', 'place_check', 't', 'control').intent).toBe('comparing')
    expect(ribbitPlanParams(facts(s[4]), 'rent', 'place_check', 't', 'control').intent).toBeUndefined()
    expect(ribbitPlanParams({ ...facts(s[4]), intent: 'comparing' }, 'offer', 'move_plan', 't', 'control').intent).toBeUndefined()
  })

  // Nov 24: a paid visitor tapped "Check a place", typed, and got a free answer; no place was checked.
  const RENTS: Array<[string, number]> = [
    ['$1,200', 1_200], ['1200', 1_200], ['1.2k', 1_200], ['$1,200 in Shreveport', 1_200], ['1200/mo', 1_200], ['1200 mo', 1_200],
    ['$1,200 in Shreveport, Louisiana', 1_200], ['1200 in Kansas City', 1_200], ['2 bed 1 bath $1,200/month', 1_200],
    ['Rent is 1,200 a month', 1_200], ['1450 Main St, 2 bed, $1,300/mo', 1_300],
  ]
  for (const [chip, source] of [[CHECK_PLACE_CHIP, 'intent']] as const) {
    it.each(RENTS)(`after ${source === 'intent' ? '"Check a place"' : '"Check another place"'}, "%s" is checked as a place`, async (typed, rent) => {
      const s = await run('rent', [{ text: '71500' }, { chip: 'NYC' }, { chip }, { text: typed }])
      expect(s[4].state.turn).toBe('R2b_more')
      expect(facts(s[4]).stateCode).toBe('NY')
      expect(named(s[4], 'ribbit_place_checked')[0].props).toMatchObject({ n: 1, rent, source })
      expect(named(s[4], 'ribbit_question_typed')).toEqual([])
    })

    it(`after ${source}, a non-rent gets the rent question again once, then goes to Ribbit`, async () => {
      const s = await run('rent', [{ text: '71500' }, { chip: 'NYC' }, { chip }, { text: 'is that too much?' }, { text: 'Bossier City' }])
      expect(said(s[4])).toBe(PLACE_RENT_AGAIN_TEXT)
      expect(s[4].state.turn).toBe('R2b')
      expect(s[4].input).toBe('money')
      expect(named(s[4], 'ribbit_place_rent_asked_again')[0].props).toEqual({ turn: 'R2b', source, link: false, too_big: false })
      expect(named(s[4], 'ribbit_question_typed')).toEqual([])
      expect(said(s[5])).toBe('answer to: Bossier City')
      expect(named(s[5], 'ribbit_question_typed')).toHaveLength(1)
    })

    // Nov 28: a paid visitor typed "500000" twice after "Check another place" and ended on Ribbit's "I didn't catch that one".
    it(`after ${source}, a number too big for a rent says so, and a bare number never goes to Ribbit`, async () => {
      const s = await run('rent', [{ text: '71500' }, { chip: 'NYC' }, { chip }, { text: '500000' }, { text: '$500,000' }, { text: '95' }, { text: '1450' }])
      expect(said(s[4])).toBe(placeTooBigText(500_000))
      expect(said(s[4])).toBe("$500,000 looks like a price or a yearly amount, not a monthly rent. What's the listing's monthly rent?")
      expect(named(s[4], 'ribbit_place_rent_asked_again')[0].props).toEqual({ turn: 'R2b', source, link: false, too_big: true })
      expect(said(s[5])).toBe(placeTooBigText(500_000))
      expect(said(s[6])).toBe(PLACE_RENT_AGAIN_TEXT)
      expect(named(s[6], 'ribbit_place_rent_asked_again')[0].props).toMatchObject({ too_big: false })
      for (const step of s.slice(4, 7)) expect(named(step, 'ribbit_question_typed')).toEqual([])
      expect(named(s[7], 'ribbit_place_checked')[0].props).toMatchObject({ n: 1, rent: 1_450, source })
    })

    it(`after ${source}, a big number inside words is still asked about once, then words go to Ribbit`, async () => {
      const s = await run('rent', [{ text: '71500' }, { chip: 'NYC' }, { chip }, { text: 'the house is 500k' }, { text: 'can I afford a 500k house?' }])
      expect(said(s[4])).toBe(placeTooBigText(500_000))
      expect(said(s[5])).toBe('answer to: can I afford a 500k house?')
    })
  }

  it('the too-big line has no em dash and no Leap or Ribbit', () => {
    expect(placeTooBigText(60_000)).not.toMatch(/—|Leap|Ribbit/)
  })

  it('a pasted listing link gets asked for its rent, and the rent after it is checked', async () => {
    const link = 'https://www.zillow.com/homedetails/123-Main-St-Bossier-City-LA-71111/12345_zpid/'
    const s = await run('rent', [{ text: '71500' }, { chip: 'NYC' }, { chip: CHECK_PLACE_CHIP }, { text: link }, { text: '$1,250' }])
    expect(said(s[4])).toBe(PLACE_LINK_TEXT)
    expect(named(s[4], 'ribbit_place_rent_asked_again')[0].props).toMatchObject({ link: true })
    expect(named(s[5], 'ribbit_place_checked')[0].props).toMatchObject({ rent: 1_250, source: 'intent' })
  })

  it('a free question after a place is checked still goes to Ribbit', async () => {
    const s = await run('rent', [{ text: '71500' }, { chip: 'NYC' }, { chip: CHECK_PLACE_CHIP }, { text: '1450' }, { text: 'does that include utilities?' }])
    expect(said(s[5])).toBe('answer to: does that include utilities?')
  })

  it('a rent card is named from the words around the rent', () => {
    expect(placeName('2 bed 1 bath $1,200/month', 1).name).toBe('2 bed 1 bath')
    expect(placeName('$1,200 in Shreveport', 1)).toEqual({ name: 'Shreveport', short: 'Shreveport' })
    expect(placeName('Rent is 1,200 a month', 1).name).toBe('Place 1')
    expect(placeName('$1,450, a 1-bed in East Austin', 1)).toEqual({ name: '1-bed in East Austin', short: 'East Austin' })
  })
})

describe('rent arm E (Dec 2026): "What\'s it for?" first, one next step after the range', () => {
  async function runE(replies: Reply[], s: ChatServices = svc()): Promise<Step[]> {
    const steps: Step[] = [start('rent', 'e')]
    for (const r of replies) steps.push(await reply(steps[steps.length - 1].state, r, s))
    return steps
  }
  const named = (step: Step, name: string) => step.events.filter((e) => e.name === name)

  it('opens on the reason, with the four picks, before any salary', () => {
    const [first] = [start('rent', 'e')]
    expect(first.state.turn).toBe('R0')
    expect(first.state.rentArm).toBe('e')
    expect(said(first)).toBe("Let's work out what rent fits. What's it for?")
    expect(first.chips.map((c) => c.value)).toEqual(INTENTS.map((o) => o.value))
    expect(named(first, 'ribbit_intent_shown')).toEqual([{ name: 'ribbit_intent_shown', props: { turn: 'R0' } }])
    // Control and a thread with no arm still open on the salary.
    for (const arm of ['control', undefined] as const) expect(start('rent', arm).state.turn).toBe('R1')
  })

  it('a pick is kept, answered once, then the salary is asked as control asks it', async () => {
    const s = await runE([{ chip: 'lease_soon' }])
    expect(facts(s[1]).intent).toBe('lease_soon')
    expect(s[1].state.turn).toBe('R1')
    expect(said(s[1])).toBe("Got it. What's your yearly salary, or your monthly take-home? Either works.")
    expect(named(s[1], 'ribbit_intent_answered')).toEqual([{ name: 'ribbit_intent_answered', props: { intent: 'lease_soon', turn: 'R0' } }])
    expect(named(s[1], 'ribbit_turn')[0].props).toMatchObject({ turn: 'R0', reply_kind: 'chip' })
  })

  it.each(INTENTS.map((o) => o.value))('the range step for %s: the nudge and its one button, then "Which city?", no spending check', async (intent) => {
    const s = await runE([{ chip: intent }, { text: '71500' }])
    const r2 = s[2]
    expect(r2.state.turn).toBe('R2')
    expect(r2.state.rentArm).toBe('e')
    expect(r2.messages.map((m) => m.text)).toEqual([r2.messages[0].text, INTENT_NUDGE[intent as Intent].text, 'Which city?'])
    expect(r2.messages[0].mathLink).toBe(true)
    expect(r2.messages[1]).toMatchObject({ intent: true, intentChosen: intent })
    expect(r2.messages.some((m) => m.appAsk)).toBe(false)
    expect(named(r2, 'ribbit_intent_shown')).toEqual([])
    expect(named(r2, 'ribbit_spending_check_shown')).toEqual([])
    expect(named(r2, 'ribbit_intent_next_shown')).toEqual([{ name: 'ribbit_intent_next_shown', props: { turn: 'R2', intent } }])
    // The range is control's.
    const [, c1] = await run('rent', [{ text: '71500' }])
    expect(r2.messages[0].text).toBe(c1.messages[0].text)
  })

  it('the button opens the same card as control\'s pick, with its app ask, and "Which city?" still takes its answer', async () => {
    const s = await runE([{ chip: 'new_job' }, { text: '71500' }, { chip: INTENT_PAYOFF_CHIP }, { chip: 'Austin' }])
    expect(s[3].messages[0].planCard?.title).toBe('Your move-in costs')
    expect(s[3].messages[0].appAsk).toMatchObject({ label: MOVE_IN_PAYOFF_ASK, why: 'move_plan', source: 'intent_payoff' })
    expect(s[3].state.turn).toBe('R2')
    expect(s[4].state.turn).not.toBe('R2')
    const cmp = await runE([{ chip: 'comparing' }, { text: '71500' }, { chip: CHECK_PLACE_CHIP }])
    expect(cmp[3].state.turn).toBe('R2b')
  })

  it('a salary typed at the first question is the salary; no reason means control\'s range step', async () => {
    const s = await runE([{ text: '71500' }])
    expect(s[1].state.turn).toBe('R2')
    expect(facts(s[1]).intent).toBeUndefined()
    expect(s[1].messages.map((m) => m.appAsk?.why).filter(Boolean)).toEqual(['spending_check'])
    expect(named(s[1], 'ribbit_intent_shown')).toEqual([{ name: 'ribbit_intent_shown', props: { turn: 'R2' } }])
  })

  it('"Just give me the number" stays in the chat: the salary question, then control\'s range step', async () => {
    const s = await runE([{ chip: INTENT_SKIP_CHIP }, { text: '71500' }])
    expect(s[1].state.turn).toBe('R1')
    expect(said(s[1])).toBe("Sure. What's your yearly salary, or your monthly take-home? Either works.")
    expect(s[1].chips).toEqual(start('rent', 'control').chips)
    expect(facts(s[1]).intent).toBeUndefined()
    expect(named(s[1], 'ribbit_intent_skipped')).toEqual([{ name: 'ribbit_intent_skipped', props: { turn: 'R0' } }])
    expect(named(s[1], 'ribbit_intent_answered')).toEqual([])
    expect(s[2].state.turn).toBe('R2')
    expect(s[2].state.rentArm).toBe('e')
    expect(s[2].messages.map((m) => m.appAsk?.why).filter(Boolean)).toEqual(['spending_check'])
  })

  it('words at the first question go to Ribbit, and the question stays open', async () => {
    const s = await runE([{ text: 'is 30% of income the rule?' }])
    expect(s[1].state.turn).toBe('R0')
    expect(said(s[1])).toContain('answer to:')
    for (const text of ['$71,500', '71k']) expect((await runE([{ text }]))[1].state.turn).toBe('R2')
  })

  it('the picker\'s "Rent I can afford" asks the reason first in E only', async () => {
    const pickE = await reply({ ...start(null).state, rentArm: 'e' }, { chip: 'rent' }, svc())
    expect(pickE.state.turn).toBe('R0')
    const pickC = await reply({ ...start(null).state, rentArm: 'control' }, { chip: 'rent' }, svc())
    expect(pickC.state.turn).toBe('R1')
  })
})

describe('rent arm F (Dec 2026): the number first, then "What\'s it for?" as the one question', () => {
  async function runF(replies: Reply[], s: ChatServices = svc()): Promise<Step[]> {
    const first = start('rent', 'f')
    const steps: Step[] = [{ ...first, state: { ...first.state, rentArm: 'f' } }]
    for (const r of replies) steps.push(await reply(steps[steps.length - 1].state, r, s))
    return steps
  }
  const named = (step: Step, name: string) => step.events.filter((e) => e.name === name)

  it('opens on the salary, as control does, then the range with only the reason question: no app button, no city chips', async () => {
    const s = await runF([{ text: '71500' }])
    expect(s[0].state.turn).toBe('R1')
    expect(s[0].chips).toEqual(start('rent', 'control').chips)
    const r2 = s[1]
    expect(r2.state.turn).toBe('R2_reason')
    expect(r2.messages.map((m) => m.text)).toEqual([r2.messages[0].text, REASON_TEXT])
    expect(r2.messages[0].mathLink).toBe(true)
    expect(r2.messages.some((m) => m.appAsk || m.intent)).toBe(false)
    expect(r2.chips.map((c) => c.value)).toEqual([...INTENTS.map((o) => o.value), INTENT_SKIP_CHIP])
    expect(named(r2, 'ribbit_win_shown')).toHaveLength(1)
    expect(named(r2, 'ribbit_intent_shown')).toEqual([{ name: 'ribbit_intent_shown', props: { turn: 'R2' } }])
    expect(named(r2, 'ribbit_spending_check_shown')).toEqual([])
    // The range is control's.
    const [, c1] = await run('rent', [{ text: '71500' }])
    expect(r2.messages[0].text).toBe(c1.messages[0].text)
  })

  it.each(INTENTS.map((o) => o.value))('a %s pick gets arm E\'s next step for it, then "Which city?"', async (intent) => {
    const s = await runF([{ text: '71500' }, { chip: intent }])
    const next = s[2]
    expect(next.state.turn).toBe('R2')
    expect(next.state.rentArm).toBe('f')
    expect(facts(next).intent).toBe(intent)
    expect(next.messages.map((m) => m.text)).toEqual([INTENT_NUDGE[intent as Intent].text, 'Which city?'])
    expect(next.messages[0]).toMatchObject({ intent: true, intentChosen: intent })
    expect(next.messages.some((m) => m.appAsk)).toBe(false)
    expect(next.chips.length).toBeGreaterThan(0)
    expect(named(next, 'ribbit_intent_answered')).toEqual([{ name: 'ribbit_intent_answered', props: { intent, turn: 'R2' } }])
    expect(named(next, 'ribbit_intent_next_shown')).toEqual([{ name: 'ribbit_intent_next_shown', props: { turn: 'R2', intent } }])
    expect(named(next, 'ribbit_win_shown')).toEqual([])
  })

  it('the pick\'s button opens its card with the app ask, and "Which city?" still takes its answer', async () => {
    const s = await runF([{ text: '71500' }, { chip: 'new_job' }, { chip: INTENT_PAYOFF_CHIP }, { chip: 'Austin' }])
    expect(s[3].messages[0].planCard?.title).toBe('Your move-in costs')
    expect(s[3].messages[0].appAsk).toMatchObject({ label: MOVE_IN_PAYOFF_ASK, why: 'move_plan', source: 'intent_payoff' })
    expect(s[3].state.turn).toBe('R2')
    expect(s[4].state.turn).not.toBe('R2')
    const cmp = await runF([{ text: '71500' }, { chip: 'comparing' }, { chip: CHECK_PLACE_CHIP }])
    expect(cmp[3].state.turn).toBe('R2b')
    const cur = await runF([{ text: '71500' }, { chip: 'curious' }, { chip: INTENT_PAYOFF_CHIP }])
    expect(cur[3].state.turn).toBe('R2_age')
  })

  it('Skip gets control\'s spending check and "Which city?", without asking the reason again', async () => {
    const s = await runF([{ text: '71500' }, { chip: INTENT_SKIP_CHIP }])
    const r = s[2]
    expect(r.state.turn).toBe('R2')
    expect(facts(r).intent).toBeUndefined()
    expect(r.messages[0].text).toBe(RANGE_SPENDING_CHECK_TEXT)
    expect(r.messages.map((m) => m.appAsk?.why).filter(Boolean)).toEqual(['spending_check'])
    expect(r.messages.some((m) => m.intent)).toBe(false)
    expect(r.messages[r.messages.length - 1].text).toBe('Which city?')
    expect(named(r, 'ribbit_intent_skipped')).toEqual([{ name: 'ribbit_intent_skipped', props: { turn: 'R2' } }])
    expect(named(r, 'ribbit_spending_check_shown')).toEqual([{ name: 'ribbit_spending_check_shown', props: { turn: 'R2' } }])
    expect(named(r, 'ribbit_intent_shown')).toEqual([])
  })

  it('a reason typed is read as its pick; a city typed is the city; a bare amount asks which it is', async () => {
    const typed = (await runF([{ text: '71500' }, { text: 'signing a lease next week' }]))[2]
    expect(facts(typed).intent).toBe('lease_soon')
    expect(named(typed, 'ribbit_intent_answered')[0].props).toEqual({ intent: 'lease_soon', turn: 'R2', typed: true })
    expect(facts((await runF([{ text: '71500' }, { text: 'new job in denver' }]))[2]).intent).toBe('new_job')
    const city = (await runF([{ text: '71500' }, { chip: 'Austin' }]))[2]
    expect(city.state.turn).not.toMatch(/^R2(_reason)?$/)
    expect(facts(city).intent).toBeUndefined()
    expect((await runF([{ text: '71500' }, { text: '99,590' }]))[2].state.turn).toBe('R2_amount')
  })

  it('comparing: the spending check comes after the first place checked, once, between the card and the next question', async () => {
    const s = await runF([{ text: '71500' }, { chip: 'comparing' }, { chip: CHECK_PLACE_CHIP }, { text: '1450' }, { text: '1700' }, { chip: 'Austin' }])
    const first = s[4]
    expect(first.state.turn).toBe('R2b_more')
    expect(first.messages.map((m) => m.text)).toEqual([first.messages[0].text, placeSpendingCheckText(1450), PLACE_NEXT_TEXT])
    expect(first.messages[1].appAsk).toMatchObject({ why: 'spending_check', note: placeSpendingCheckNote(1450) })
    expect(named(first, 'ribbit_spending_check_shown')).toEqual([{ name: 'ribbit_spending_check_shown', props: { turn: 'R2b', after: 'place' } }])
    for (const later of s.slice(5)) expect(later.messages.some((m) => m.appAsk?.why === 'spending_check')).toBe(false)
  })

  it('curious: the spending check at the city answer, above its question, unless an app button was tapped', async () => {
    const s = await runF([{ text: '71500' }, { chip: 'curious' }, { chip: 'Austin' }])
    const city = s[3]
    const msgs = city.messages
    expect(msgs[msgs.length - 2].appAsk?.why).toBe('spending_check')
    expect(msgs[msgs.length - 2].text).toBe(RANGE_SPENDING_CHECK_TEXT)
    expect(msgs[msgs.length - 1].appAsk).toBeUndefined()
    expect(city.state.ui?.ask ?? '').not.toMatch(/spend/)
    expect(named(city, 'ribbit_spending_check_shown')).toEqual([{ name: 'ribbit_spending_check_shown', props: { turn: 'R3', after: 'city' } }])
    // Tapped "See my net worth" (the page sets appTapped): no spending check after it.
    const tapped: ChatState = { ...s[2].state, facts: { ...s[2].state.facts, appTapped: true } }
    const after = await reply(tapped, { chip: 'Austin' }, svc())
    expect(after.messages.some((m) => m.appAsk?.why === 'spending_check')).toBe(false)
  })

  it('lease and new job get no later spending check: their card carries the app ask', async () => {
    for (const intent of ['lease_soon', 'new_job']) {
      const s = await runF([{ text: '71500' }, { chip: intent }, { chip: 'Austin' }])
      expect(s[3].messages.some((m) => m.appAsk?.why === 'spending_check')).toBe(false)
      expect(named(s[3], 'ribbit_spending_check_shown')).toEqual([])
    }
    // Control's own comparing pick is unchanged: no spending check after its place.
    const c = await run('rent', [{ text: '71500' }])
    const picked: ChatState = { ...c[1].state, facts: { ...c[1].state.facts, intent: 'comparing' } }
    const asked = await reply(picked, { chip: CHECK_PLACE_CHIP }, svc())
    const fit = await reply(asked.state, { text: '1450' }, svc())
    expect(fit.messages.some((m) => m.appAsk?.why === 'spending_check')).toBe(false)
  })

  it('a corrected pay after the range gets the new range and "Which city?", not the question again', async () => {
    const s = await runF([{ text: '71500' }, { chip: 'curious' }, { text: 'my take home is 3900 a month' }])
    expect(s[3].state.turn).toBe('R2')
    expect(s[3].messages[s[3].messages.length - 1].text).toBe('Which city?')
    expect(named(s[3], 'ribbit_intent_shown')).toEqual([])
  })
})

describe('the "What\'s this for?" pick\'s card (Nov 29)', () => {
  const named = (step: Step, name: string) => step.events.filter((e) => e.name === name)
  // The page sets the pick on the thread's facts (no turn), then the card button is a chip.
  async function payoff(intent: Intent | undefined, first: Reply[] = [{ text: '71500' }]) {
    const s = await run('rent', first)
    const before = s[s.length - 1]
    const picked: ChatState = { ...before.state, facts: { ...before.state.facts, ...(intent ? { intent } : {}) } }
    const card = await reply(picked, { chip: INTENT_PAYOFF_CHIP }, svc())
    return { before, card, again: await reply(card.state, { chip: INTENT_PAYOFF_CHIP }, svc()) }
  }
  const rows = (step: Step) => Object.fromEntries(step.messages[0].planCard!.known.map((r) => [r.label, r.value]))
  const money = (v: string) => Number(v.replace(/[^\d]/g, ''))

  // Just curious (Dec 2): the age first, then when they could retire. dMonth's 20%, as the engine splits it.
  const save20 = (take: number) => take - Math.round(take * 0.5) - Math.round(take * 0.3)
  const retireRows = (step: Step) => Object.fromEntries(step.messages[0].planCard!.known.map((r) => [r.label, r.value]))

  it('just curious: the age first, on a turn of its own', async () => {
    const { card } = await payoff('curious')
    expect(card.state.turn).toBe('R2_age')
    expect(card.messages.map((m) => m.text)).toEqual([AGE_QUESTION])
    expect(card.chips).toEqual(AGE_CHIPS)
    expect(card.input).toBe('money')
    expect(amountHint(card.state)).toBe('Your age, like 27')
    expect(named(card, 'ribbit_age_asked')).toEqual([{ name: 'ribbit_age_asked', props: { turn: 'R2' } }])
    expect(named(card, 'ribbit_app_ask_shown')).toEqual([])
    expect(facts(card).intentPayoff).toBe('curious')
  })

  it('then when they could retire at the middle of the range, the rent and savings levers, and "See my net worth"; "Which city?" is open again', async () => {
    const { before, card } = await payoff('curious')
    const out = await reply(card.state, { chip: 'age:27' }, svc())
    const f = facts(out)
    const take = Math.round(f.takeHomeMonthly!)
    const rent = Math.round((f.range!.low + f.range!.high) / 2 / 25) * 25
    const save = save20(take)
    const more = save + Math.round(take * 0.05)
    const at = (monthly: number) => Math.round(27 + yearsToRetire(monthly, take - monthly))
    const [retire, cheaper, saveMore, both] = [at(save), at(save + 200), at(more), at(more + 200)]
    const usd = (n: number) => `$${n.toLocaleString('en-US')}`
    const sooner = (n: number) => `Around ${n}, ${retire - n} years sooner`
    expect(retire).toBeLessThanOrEqual(65)
    expect(f.age).toBe(27)
    expect(out.messages).toHaveLength(2)
    const [m, ask] = out.messages
    expect(m).toMatchObject({ figureLabel: 'Saving 20% from today', figure: `Retire around ${retire}`, fine: RETIRE_FINE })
    expect(m.text).toBe(`That's ${usd(save)} a month at ${usd(rent)} rent, the middle of your range. Two levers move it: your rent and how much you save.`)
    expect(m.planCard!.title).toBe(`Your future at ${usd(rent)} rent`)
    const r = retireRows(out)
    expect(r).toEqual({
      'Left after rent': `${usd(take - rent)}/mo`,
      'Saving 20%': `${usd(save)}/mo`,
      'Saved by 40 (estimate)': r['Saved by 40 (estimate)'],
      'Retire at 20% (estimate)': `Around ${retire}`,
      [`At ${usd(rent - 200)} rent`]: sooner(cheaper),
      [`Saving 25% (${usd(more)}/mo)`]: sooner(saveMore),
      Both: sooner(both),
    })
    // Each lever moves it earlier, and both together most.
    expect(cheaper).toBeLessThan(retire)
    expect(saveMore).toBeLessThan(retire)
    expect(both).toBeLessThan(Math.min(cheaper, saveMore))
    expect(m.appAsk).toBeUndefined()
    expect(ask.text).toBe(RETIRE_ASK_TEXT)
    expect(ask.appAsk).toEqual({ label: RETIRE_PAYOFF_ASK, why: 'net_worth', note: PAYOFF_NOTE, source: 'intent_payoff' })
    expect(RETIRE_PAYOFF_ASK).toBe('See my net worth')
    expect(named(out, 'ribbit_age_answered')).toEqual([{ name: 'ribbit_age_answered', props: { turn: 'R2', age_band: '25_29', answered: 'chip' } }])
    expect(named(out, 'ribbit_intent_payoff_shown')).toEqual([{ name: 'ribbit_intent_payoff_shown', props: {
      turn: 'R2', intent: 'curious', card: 'retire', headline: 'base', retire_age: retire, rent_lever_age: cheaper, save_lever_age: saveMore, both_age: both,
    } }])
    expect(named(out, 'ribbit_app_ask_shown')[0].props).toMatchObject({ why: 'net_worth', source: 'intent_payoff', intent: 'curious' })
    // Back where the button was tapped: the city question, its chips, and its answer.
    expect(out.state.turn).toBe('R2')
    expect(out.chips).toEqual(before.chips)
    expect(out.state.ui!.ask).toBe(before.state.ui!.ask)
    expect(f.ageReturn).toBeUndefined()
    expect(f.pick).toBeUndefined()
    const next = await reply(out.state, { chip: 'NYC' }, svc())
    expect(next.state.turn).not.toBe('R2')
  })

  it('past 65 the headline is both levers together, and the 20% answer is a row, so it does not land as bad news', async () => {
    const { card } = await payoff('curious')
    const out = await reply(card.state, { chip: 'age:40' }, svc())
    const take = Math.round(facts(out).takeHomeMonthly!)
    const save = save20(take)
    const more = save + Math.round(take * 0.05)
    const at = (monthly: number) => Math.round(40 + yearsToRetire(monthly, take - monthly))
    const [retire, both] = [at(save), at(more + 200)]
    expect(retire).toBeGreaterThan(65)
    const m = out.messages[0]
    expect(m).toMatchObject({ figureLabel: 'Saving 25%, $200 less rent', figure: `Retire around ${both}` })
    expect(m.text).toMatch(new RegExp(`it's around ${retire}\\. Two levers move it: your rent and how much you save\\.$`))
    expect(retireRows(out)['Retire at 20% (estimate)']).toBe(`Around ${retire}`)
    expect(retireRows(out).Both).toBe(`Around ${both}, ${retire - both} years sooner`)
    expect(named(out, 'ribbit_intent_payoff_shown')[0].props).toMatchObject({ headline: 'levers', retire_age: retire, both_age: both })
  })

  it('the math, by hand: $4,300 take-home at 26 saves $860 and retires around 56; $200 less rent, around 52', () => {
    // 25 x $3,440 x 12 = $1,032,000 at 7%/12 a month: n = ln(1 + 1,032,000 x 0.0058333 / 860) / ln(1.0058333) = 357.5 months.
    expect(yearsToRetire(860, 3440)).toBeCloseTo(29.79, 2)
    expect(Math.round(26 + yearsToRetire(860, 3440))).toBe(56)
    expect(Math.round(26 + yearsToRetire(1060, 3240))).toBe(52)
    expect(yearsToRetire(0, 3440)).toBe(Infinity)
  })

  it('a typed age works; an age past 37 shows 10 years out, past 80 no years sooner; anything else answers the question the age interrupted', async () => {
    const { before, card } = await payoff('curious')
    for (const [text, age] of [["I'm 31", 31], ['27 years old', 27], ['45', 45]] as const) {
      const out = await reply(card.state, { text }, svc())
      expect(facts(out).age).toBe(age)
      expect(named(out, 'ribbit_age_answered')[0].props).toMatchObject({ answered: 'typed' })
    }
    // 55 at 20% is past 80: no "years sooner" against that, the levers say only where they land.
    const late = await reply(card.state, { text: '55' }, svc())
    const lr = retireRows(late)
    expect(lr['Retire at 20% (estimate)']).toBe('After 80')
    expect(lr['Saved in 10 years (estimate)']).toBeDefined()
    expect(Object.values(lr).some((v) => v.includes('sooner'))).toBe(false)
    expect(late.messages[0].figure).toMatch(/^Retire (around \d+|after 80)$/)
    expect(named(late, 'ribbit_intent_payoff_shown')[0].props).toMatchObject({ headline: 'levers', retire_age: 81 })
    for (const n of ['12', '99', '1500']) expect(readAge(undefined, n)).toBeUndefined()
    // A city typed instead: the age question is dropped, and the city answers "Which city?" as it would have.
    const city = await reply(card.state, { text: 'Austin' }, svc())
    const direct = await reply(before.state, { text: 'Austin' }, svc())
    expect(named(city, 'ribbit_age_skipped')).toEqual([{ name: 'ribbit_age_skipped', props: { turn: 'R2' } }])
    expect(city.state.turn).toBe(direct.state.turn)
    expect(city.messages.map((m) => m.text)).toEqual(direct.messages.map((m) => m.text))
    expect(facts(city).age).toBeUndefined()
  })

  for (const intent of ['lease_soon', 'new_job'] as const) {
    it(`${intent}: the cash before the keys from the range, estimates labelled, then "Plan your first month in the app"`, async () => {
      const { card } = await payoff(intent)
      const f = facts(card)
      const take = Math.round(f.takeHomeMonthly!)
      const up = calculateUpfrontCash(f.range!, take)
      const span = (a: number, b: number) => `$${a.toLocaleString('en-US')}–$${b.toLocaleString('en-US')}`
      const m = card.messages[0]
      expect(m.planCard!.title).toBe('Your move-in costs')
      expect(rows(card)).toEqual({
        'Deposit, one month (estimate)': span(f.range!.low, f.range!.high),
        "First month's rent": span(f.range!.low, f.range!.high),
        'Living until the first paycheck (estimate)': `$${Math.round(up.gapLiving).toLocaleString('en-US')}`,
        'Moving and setup (estimate)': `$${up.movingSetup.toLocaleString('en-US')}`,
        'Cash to have ready, rounded': span(up.low, up.high),
        'Left each month after rent': span(take - f.range!.high, take - f.range!.low),
      })
      expect(m.text).toContain('estimates from your range')
      expect(m.appAsk).toEqual({ label: MOVE_IN_PAYOFF_ASK, why: 'move_plan', note: PAYOFF_NOTE, source: 'intent_payoff' })
      expect(named(card, 'ribbit_intent_payoff_shown')[0].props).toEqual({ turn: 'R2', intent, card: 'move_in' })
      // The app's move plan landing reads the top of the upfront range; the pick rides along.
      const link = ribbitPlanParams(f, 'rent', 'move_plan', 't', 'control')
      expect(link.upfront).toBe(String(up.high))
      expect(link.intent).toBe(intent)
      expect(link.rent).toBeUndefined()
    })
  }

  it('once a thread, and never for comparing, no pick, or before a range', async () => {
    const curious = await payoff('curious')
    expect(curious.again.messages).toEqual([])
    expect(named(curious.again, 'ribbit_intent_payoff_shown')).toEqual([])
    expect(curious.again.chips).toEqual(curious.card.chips)
    for (const intent of ['comparing', undefined] as const) {
      const { card } = await payoff(intent)
      expect(card.messages).toEqual([])
      expect(card.state.turn).toBe('R2')
      expect(facts(card).intentPayoff).toBeUndefined()
    }
    const s = await run('rent', [])
    const early = await reply({ ...s[0].state, facts: { intent: 'curious' } }, { chip: INTENT_PAYOFF_CHIP }, svc())
    expect(early.messages).toEqual([])
    expect(early.state.turn).toBe('R1')
  })

  it('the cards\' words: no em dashes, no Leap or Ribbit', async () => {
    const lease = (await payoff('lease_soon')).card.messages
    const curious = await reply((await payoff('curious')).card.state, { chip: 'age:27' }, svc())
    for (const m of [...lease, ...curious.messages]) {
      const words = [m.text, m.fine, m.figure, m.figureLabel, m.planCard?.title, ...(m.planCard?.known ?? []).flatMap((r) => [r.label, r.value]), m.appAsk?.label, m.appAsk?.note].filter(Boolean).join(' ')
      expect(words).not.toMatch(/\u2014|Leap|Ribbit/)
    }
    expect([AGE_QUESTION, ...AGE_CHIPS.map((c) => c.label)].join(' ')).not.toMatch(/\u2014|Leap|Ribbit/)
  })
})

describe('"Where should my first paycheck go?" (Nov 29)', () => {
  // /api/tax as the tool page calls it: told the pre-tax money, it taxes the salary less it.
  const calls: Array<{ salary: number; state: string; pretax?: number }> = []
  const paySvc = (over: Partial<ChatServices> = {}) => svc({
    tax: async (salary, state, pretax) => {
      calls.push({ salary, state, pretax })
      // As the route answers: income tax falls with the pre-tax money, FICA does not, and take-home is salary less tax.
      const federal = 6_500 - (pretax ?? 0) * 0.12
      const st = state === 'TX' ? 0 : 2_500 - (pretax ?? 0) * 0.044
      return { netIncomeAnnual: salary - federal - st - 5_508, federalTaxAnnual: federal, stateTaxAnnual: st, ficaTaxAnnual: 5_508, taxSource: 'test' }
    },
    ...over,
  })
  const full: Reply[] = [{ text: '72000' }, { text: 'Colorado' }, { chip: 'biweekly' }, { text: '100% up to 5%' }, { chip: 'yes' }, { text: 'Jan 5 2027' }]

  it('asks for the salary with no options, then the state, the pay cycle, the match, the HSA plan and the start', async () => {
    const steps = await run('paycheck', full, paySvc())
    expect(steps[0].state.turn).toBe('F1')
    expect(steps[0].chips).toEqual([])
    expect(steps[0].input).toBe('money')
    expect(steps.map((s) => s.state.turn)).toEqual(['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7'])
    expect(said(steps[2])).toBe('How often does it pay?')
    expect(steps[2].chips.map((c) => c.label)).toEqual(['Every two weeks', 'Twice a month', 'Once a month', 'Every week', 'Not sure'])
    expect(said(steps[4])).toMatch(/HSA/)
  })

  it('gives the tool page\'s numbers: computeFirstPaycheck on the same answers, with /api/tax told the pre-tax money', async () => {
    calls.length = 0
    const steps = await run('paycheck', full, paySvc())
    const end = steps[steps.length - 1]
    const pretax = 72_000 * 0.05 + HSA_RECOMMENDED_START
    expect(calls[calls.length - 1]).toEqual({ salary: 72_000, state: 'CO', pretax })
    const tool = computeFirstPaycheck({
      salaryAnnual: 72_000, stateCode: 'CO', payFrequency: 'biweekly', matchRatePct: 100, matchCapPct: 5, hsaEligible: true,
      startDate: '2027-01-05', takeHomeAnnualOverride: 72_000 - (6_500 - pretax * 0.12) - (2_500 - pretax * 0.044) - 5_508 - pretax,
    })
    const card = end.messages[0]
    expect(card.figure).toBe(`$${Math.round(tool.takeHomePerCheck).toLocaleString('en-US')}`)
    expect(card.math).toEqual([
      { label: '401(k) contribution', value: '5%' },
      { label: 'Roth or traditional', value: tool.rothOrTraditional },
      { label: 'HSA contribution', value: `$${Math.round(tool.hsaPerCheck).toLocaleString('en-US')} per check` },
      { label: 'W-4', value: 'Single, no extra withholding' },
      { label: 'Enrollment likely closes', value: 'Feb 4, 2027' },
    ])
    expect(said(end)).toContain(`$${Math.round(tool.contributionPerCheck).toLocaleString('en-US')} a check before tax`)
    expect(end.events.map((e) => e.name)).toEqual(expect.arrayContaining(['ribbit_win_shown', 'ribbit_paycheck_shown']))
    expect(end.events.find((e) => e.name === 'ribbit_paycheck_shown')!.props).toEqual({ pay_frequency: 'biweekly', match: 'known', hsa: 'yes', start: 'date', tax_source: 'api' })
    expect(end.chips.map((c) => c.value)).toEqual(['keep', '__math__'])
  })

  it('"not sure" of the match uses the example formula and says so; no match puts in nothing to hit', async () => {
    const unsure = await run('paycheck', [full[0], full[1], full[2], { chip: 'unknown' }, { chip: 'no' }, { chip: 'unsure' }], paySvc())
    const end = unsure[unsure.length - 1]
    expect(end.messages[0].math![0]).toEqual({ label: '401(k) contribution', value: 'Your match cap' })
    expect(said(end)).toMatch(new RegExp(`for example, put in ${EXAMPLE_MATCH_CAP_PCT}%`))
    expect(said(end)).toMatch(/assumes the example/)
    expect(end.messages[0].math!.map((r) => r.label)).not.toContain('HSA contribution')
    expect(end.messages[0].math!.map((r) => r.label)).not.toContain('Enrollment likely closes')
    const none = await run('paycheck', [full[0], full[1], full[2], { chip: 'none' }, { chip: 'unsure' }, { chip: 'working' }], paySvc())
    const noneEnd = none[none.length - 1]
    expect(noneEnd.messages[0].math![0]).toEqual({ label: '401(k) contribution', value: '0%' })
    expect(said(noneEnd)).toMatch(/No match, so there is no amount you have to hit/)
    expect(said(noneEnd)).toMatch(/If the plan you pick has an HSA/)
  })

  it('asks the pay cycle rather than guess it, and reads one typed', async () => {
    const [, , atCycle] = await run('paycheck', [full[0], full[1]], paySvc())
    const unsure = await reply(atCycle.state, { chip: 'unsure' }, paySvc())
    expect(unsure.state.turn).toBe('F3')
    expect(said(unsure)).toMatch(/26 paychecks a year and twice a month is 24/)
    expect(unsure.chips.map((c) => c.value)).toEqual(['biweekly', 'semimonthly', 'monthly', 'weekly'])
    for (const [typed, v] of [['every two weeks', 'biweekly'], ['semi-monthly', 'semimonthly'], ['1st and 15th', 'semimonthly'], ['monthly', 'monthly'], ['weekly', 'weekly']] as const) {
      const r = await reply(atCycle.state, { text: typed }, paySvc())
      expect([typed, r.state.facts.payFrequency]).toEqual([typed, v])
    }
  })

  it('a small number is asked as a month, a bare one as an hour or a year, and "401k" is a question', async () => {
    const [first] = await run('paycheck', [], paySvc())
    const month = await reply(first.state, { text: '5000' }, paySvc())
    expect(month.state.turn).toBe('F1')
    expect(said(month)).toMatch(/Is \$5,000 a month\?/)
    const bare = await reply(first.state, { text: '45' }, paySvc())
    expect(bare.state.turn).toBe('F1_basis')
    const hourly = await reply(bare.state, { chip: 'hourly' }, paySvc())
    expect(hourly.state.facts.salary).toBe(45 * 40 * 52)
    expect(hourly.state.turn).toBe('F2')
    const q = await reply(first.state, { text: 'how much should I put in my 401k?' }, paySvc())
    expect(q.state.facts.salary).toBeUndefined()
    expect(said(q)).toBe('answer to: how much should I put in my 401k?')
  })

  it('reads a start date with or without a year', () => {
    const now = new Date(2026, 10, 29)
    expect(parseStartDate('Jan 5', now)).toBe('2027-01-05')
    expect(parseStartDate('December 1st', now)).toBe('2026-12-01')
    expect(parseStartDate('12/15', now)).toBe('2026-12-15')
    expect(parseStartDate('1/5/27', now)).toBe('2027-01-05')
    expect(parseStartDate('November 20', now)).toBe('2026-11-20')
    expect(parseStartDate('next monday', now)).toBeNull()
    expect(parseStartDate('soon', now)).toBeNull()
  })

  it('reads a month alone as its 1st (mid the 15th, late or end the last day)', () => {
    const now = new Date(2026, 10, 29)
    expect(parseStartDate('May', now)).toBe('2027-05-01')
    expect(parseStartDate('in June', now)).toBe('2027-06-01')
    expect(parseStartDate('mid-July', now)).toBe('2027-07-15')
    expect(parseStartDate('end of February', now)).toBe('2027-02-28')
    expect(parseStartDate('December', now)).toBe('2026-12-01')
    expect(parseStartDate('Sept 2027', now)).toBe('2027-09-01')
    expect(parseStartDate('maybe', now)).toBeNull()
  })

  it('"May" at the start date goes on to the plan; a few words that are not a date get an example, not Ribbit', async () => {
    const atStart = await run('paycheck', full.slice(0, -1), paySvc())
    const f6 = atStart[atStart.length - 1].state
    expect(f6.turn).toBe('F6')
    const may = await reply(f6, { text: 'May' }, paySvc())
    expect(may.state.facts.startDate).toMatch(/^\d{4}-05-01$/)
    expect(may.state.turn).toBe('F7')
    const miss = await reply(f6, { text: 'after graduation' }, paySvc())
    expect(said(miss)).toBe(START_AGAIN_TEXT)
    expect(miss.state.turn).toBe('F6')
    expect(miss.chips.map((c) => c.value)).toEqual(['working', 'unsure'])
  })

  it('the math is one check from gross to what lands, and "Yes, keep it" is the plan card', async () => {
    const steps = await run('paycheck', full, paySvc())
    const end = steps[steps.length - 1]
    const math = await reply(end.state, { chip: '__math__' }, paySvc())
    const rows = math.messages[0].math!
    const n = (v: string) => Number(v.replace(/[^0-9.]/g, '')) * (v.startsWith('−') ? -1 : 1)
    const lands = rows.find((r) => r.strong)!
    const sum = rows.slice(0, rows.indexOf(lands)).reduce((a, r) => a + n(r.value), 0)
    expect(Math.abs(sum - n(lands.value))).toBeLessThanOrEqual(3)
    expect(rows[0].label).toBe('Gross pay, 26 checks a year')
    expect(math.chips.map((c) => c.value)).toEqual(['keep'])
    const kept = await reply(end.state, { chip: 'keep' }, paySvc())
    const plan = kept.messages[kept.messages.length - 1]
    expect(kept.state.turn).toBe('F8')
    expect(plan.appAsk?.why).toBe('plan_preview')
    expect(plan.planCard!.known[0]).toEqual({ label: 'Take-home a paycheck', value: end.messages[0].figure })
    expect(plan.planCard!.locked).toContain('Did the 5% actually come out?')
    expect(ribbitPlanParams(kept.state.facts, 'paycheck', 'plan_preview', 't')).toEqual(expect.objectContaining({ flow: 'offer', salary: '72000', state: 'CO', match_rate: '100', match_cap: '5' }))
  })

  it('the picker sends a typed first-paycheck question here, and the copy has no em dash, "Leap" or "Ribbit"', async () => {
    const picked = await run(null, [{ text: 'Where should my first paycheck go?' }], paySvc())
    expect(picked[1].state.flow).toBe('paycheck')
    expect(picked[1].state.turn).toBe('F1')
    const runs = [
      await run('paycheck', full, paySvc()),
      await run('paycheck', [full[0], full[1], { chip: 'unsure' }, full[2], { chip: 'unknown' }, { chip: 'unsure' }, { chip: 'working' }], paySvc()),
    ]
    for (const steps of runs) {
      const words = steps.flatMap((st) => st.messages.flatMap((m) => [m.text, ...(m.math ?? []).flatMap((r) => [r.label, r.value])])).join(' ')
      expect(words).not.toMatch(/—|Leap|Ribbit/)
    }
  })
})

