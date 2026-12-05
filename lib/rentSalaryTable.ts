import { STANDARD_DEDUCTION_2026_SINGLE } from '@/lib/firstPaycheck/constants'
import { localTaxAnnual } from '@/lib/localTax'
import { calculateRentRange } from '@/lib/rent'

/**
 * The rent page's worked answer and salary table: what the calculator returns
 * for a single filer in New York City with no debt payments.
 *
 * Take-home comes from /api/tax, which prices tax with API Ninjas in
 * production, so these net figures are MEASURED against the live route rather
 * than recomputed: the local fallback understates New York state tax (see
 * SETTLED in lib/rentCampaign/example.ts), and the page has to quote what a
 * visitor typing the same salary will see. Measured 5 December 2026,
 * POST /api/tax { salaryAnnual, state: 'NY' }. Re-measure when the tax year
 * changes; the low end of the $70,000 band sits $1 from a rounding step.
 *
 * NYC's own income tax and the 28-35% band are then applied with the same
 * functions RentTool uses, so the rows cannot drift from the calculator's
 * arithmetic.
 */
const MEASURED_NET_ANNUAL_NY: Record<number, number> = {
  50_000: 40_689,
  60_000: 48_184,
  70_000: 55_329,
  85_000: 65_072,
  100_000: 74_798,
  120_000: 87_688,
}

export const RENT_TABLE_PLACE = 'New York City'

export interface RentTableRow {
  salary: number
  takeHomeMonthly: number
  rentLow: number
  rentHigh: number
}

export const RENT_SALARY_TABLE: readonly RentTableRow[] = Object.entries(MEASURED_NET_ANNUAL_NY).map(
  ([salary, net]) => {
    const gross = Number(salary)
    const takeHomeMonthly = (net - localTaxAnnual('NYC', Math.max(0, gross - STANDARD_DEDUCTION_2026_SINGLE))) / 12
    const { low, high } = calculateRentRange(takeHomeMonthly, 0)
    return { salary: gross, takeHomeMonthly: Math.round(takeHomeMonthly), rentLow: low, rentHigh: high }
  },
)

/** The row the subhead and the FAQ quote. */
export const RENT_ANSWER = RENT_SALARY_TABLE.find((r) => r.salary === 70_000)!
