import { runPayoffScenario } from './calculation'

/**
 * The payoff page's worked answer and comparison table, run through the
 * calculator's own scenario function so the copy cannot drift from what the
 * tool returns for the same balance and rate.
 */
export const PAYOFF_EXAMPLE = { balance: 5_000, apr: 22 } as const

export const PAYOFF_ROWS = [0, 100, 200].map((extraMonthly) => {
  const r = runPayoffScenario([{ id: 'example', name: 'Card', ...PAYOFF_EXAMPLE }], extraMonthly)
  return { extraMonthly, months: r.months, totalInterest: Math.round(r.totalInterest) }
})

export const [PAYOFF_MINIMUM, PAYOFF_PLUS_100, PAYOFF_PLUS_200] = PAYOFF_ROWS
