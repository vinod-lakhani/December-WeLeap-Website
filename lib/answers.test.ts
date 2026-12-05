import { describe, expect, it } from 'vitest'

import { ANSWER } from './offer/example'
import { PAYOFF_MINIMUM, PAYOFF_PLUS_100, PAYOFF_PLUS_200 } from './creditCardPayoff/example'
import { RENT_ANSWER, RENT_SALARY_TABLE } from './rentSalaryTable'

/**
 * The worked numbers quoted in subheads, tables and FAQ answers. They are
 * computed, so these pin them: if a calculator change moves one, this fails
 * and the copy that quotes it gets re-read rather than silently changing.
 */
describe('worked answers', () => {
  it('rent: $70,000 in New York City', () => {
    expect(RENT_ANSWER).toMatchObject({ rentLow: 1_250, rentHigh: 1_550 })
    expect(RENT_SALARY_TABLE.map((r) => [r.salary, r.rentLow, r.rentHigh])).toEqual([
      [50_000, 925, 1_150],
      [60_000, 1_075, 1_350],
      [70_000, 1_250, 1_550],
      [85_000, 1_450, 1_825],
      [100_000, 1_675, 2_075],
      [120_000, 1_950, 2_425],
    ])
  })

  it('credit card: $5,000 at 22% APR', () => {
    expect(PAYOFF_MINIMUM).toMatchObject({ months: 230, totalInterest: 8_100 })
    expect(PAYOFF_PLUS_100).toMatchObject({ months: 40, totalInterest: 1_767 })
    expect(PAYOFF_PLUS_200).toMatchObject({ months: 23, totalInterest: 1_025 })
  })

  it('offer: $75,000 with a 4% match', () => {
    expect(ANSWER.total).toBe(78_000)
  })
})
