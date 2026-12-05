'use client';

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { ResultAnnouncement } from '@/components/ResultAnnouncement';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  calculateEmergencyFundTarget,
  getMilestones,
  monthsToReach,
  suggestMonthlySavings,
  type EmergencyFundInputs,
  type IncomeStability,
  type CreditCardDebt,
} from '@/lib/emergencyFund/calculation';
import { formatCurrency } from '@/lib/rounding';
import { track } from '@/lib/analytics';
import { claimToolCompletion, useResultShown } from '@/lib/tool-funnel'
import { nextRunIndex } from '@/lib/run-index';
import { trackLeapShown } from '@/lib/leap-shown';
import { ToolFeedbackQuestionnaire } from '@/components/ToolFeedbackQuestionnaire';
import { AppCta } from '@/components/AppCta';

/**
 * NOT the current route — the route is /how-much-emergency-fund-do-i-need.
 *
 * This is the `page` value `emergency_fund_form_start`,
 * `emergency_fund_cta_click`, `emergency_fund_calculated`,
 * `emergency_fund_results_viewed`, `emergency_fund_scenario_slider_changed`,
 * `emergency_fund_recalculate_clicked` and `emergency_fund_feedback_submitted`
 * have always sent, and all seven predate the rename. Their history is recorded
 * under this string, so a saved report filtering on it would quietly drop to
 * zero if this moved. Same arrangement as `legacyPage` on ToolPageView and as
 * `PAGE` in SmartPurchaseTool and ImpactTool: the shared funnel events report
 * the real URL, the legacy per-tool events keep their own past.
 */
const PAGE = '/emergency-fund-target';

const INCOME_STABILITY_OPTIONS: { value: IncomeStability; label: string }[] = [
  { value: 'very_stable', label: 'Very stable salary' },
  { value: 'mostly_stable', label: 'Mostly stable salary' },
  { value: 'somewhat_variable', label: 'Somewhat variable' },
  { value: 'freelance', label: 'Freelance / unpredictable' },
];

const CREDIT_CARD_OPTIONS: { value: CreditCardDebt; label: string }[] = [
  { value: 'no', label: 'No' },
  { value: 'occasionally', label: 'Occasionally' },
  { value: 'yes', label: 'Yes' },
];

const SCENARIO_TRADEOFFS: Record<number, { pros: string; cons?: string }> = {
  2: { pros: 'Frees up money for investing sooner', cons: 'Less protection if income is disrupted' },
  2.5: { pros: 'Light buffer, frees up money sooner', cons: 'Less protection if income is disrupted' },
  3: { pros: 'Safer than average early-career users', cons: 'Frees up money for investing sooner' },
  3.5: { pros: 'Solid early-career buffer', cons: 'Takes a bit longer to reach' },
  4: { pros: 'Strong buffer for most situations', cons: 'Takes longer to reach' },
  4.5: { pros: 'Strong protection for most situations', cons: 'Takes longer to reach' },
  5: { pros: 'Stronger protection if income disruption occurs', cons: 'Takes longer to reach' },
  5.5: { pros: 'Very strong protection', cons: 'Longer time to reach' },
  6: { pros: 'Maximum protection for variable income or dependents', cons: 'Longest time to reach' },
};

export function EmergencyFundTool() {
  const [step, setStep] = useState<'landing' | 'form' | 'results'>('landing');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [monthlyExpenses, setMonthlyExpenses] = useState('');
  const [incomeStability, setIncomeStability] = useState<IncomeStability>('mostly_stable');
  const [hasDependents, setHasDependents] = useState<'yes' | 'no'>('no');
  const [currentSavings, setCurrentSavings] = useState('');
  const [creditCardDebt, setCreditCardDebt] = useState<CreditCardDebt>('no');
  const [monthlySavings, setMonthlySavings] = useState('');
  const [scenarioMonths, setScenarioMonths] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formStartedRef = useRef(false);
  const resultsViewedRef = useRef(false);

  const incomeNum = useMemo(() => parseFloat(monthlyIncome) || 0, [monthlyIncome]);
  const expensesNum = useMemo(() => parseFloat(monthlyExpenses) || 0, [monthlyExpenses]);
  const savingsNum = useMemo(() => parseFloat(currentSavings) || 0, [currentSavings]);
  const savingsRateNum = useMemo(() => parseFloat(monthlySavings) || 0, [monthlySavings]);

  const inputs: EmergencyFundInputs = useMemo(
    () => ({
      monthlyIncome: incomeNum,
      monthlyExpenses: expensesNum,
      incomeStability,
      hasDependents: hasDependents === 'yes',
      currentSavings: savingsNum,
      creditCardDebt,
    }),
    [incomeNum, expensesNum, incomeStability, hasDependents, savingsNum, creditCardDebt]
  );

  const result = useMemo(() => {
    if (incomeNum <= 0 || expensesNum <= 0) return null;
    return calculateEmergencyFundTarget(inputs);
  }, [inputs, incomeNum, expensesNum]);

  const suggestedSavings = useMemo(
    () => suggestMonthlySavings(incomeNum, expensesNum),
    [incomeNum, expensesNum]
  );

  const displayMonths = scenarioMonths ?? result?.targetMonths ?? 3;
  const displayTarget = expensesNum * displayMonths;
  const hasMetTarget = savingsNum >= displayTarget && displayTarget > 0;
  const milestones = useMemo(
    () => getMilestones(expensesNum, displayMonths),
    [expensesNum, displayMonths]
  );

  const monthsToTarget = useMemo(() => {
    if (!result || savingsRateNum <= 0) return null;
    const target = scenarioMonths ? expensesNum * scenarioMonths : result.targetDollars;
    return monthsToReach(savingsNum, target, savingsRateNum);
  }, [result, savingsNum, savingsRateNum, expensesNum, scenarioMonths]);

  const firstMilestone = milestones[0];
  const monthsToFirstMilestone =
    firstMilestone && savingsRateNum > 0
      ? monthsToReach(savingsNum, firstMilestone.targetDollars, savingsRateNum)
      : null;

  // Second step of the funnel: tool_viewed -> tool_engaged -> tool_completed ->
  // tool_cta_clicked -> cta_click_signup. `emergency_fund_form_start` already
  // fired once per visit but under a tool-specific name, so it could not be the
  // middle step of a funnel keyed on the shared events. Both fire from the same
  // guard, so the counts stay identical.
  const handleFormStart = useCallback((field: string) => {
    if (!formStartedRef.current) {
      formStartedRef.current = true;
      track('tool_engaged', { tool: 'emergency_fund', first_field: field });
      track('emergency_fund_form_start', { page: PAGE, tool_version: 'emergency_fund_v1' });
    }
  }, []);

  const handleFindTarget = useCallback(() => {
    track('emergency_fund_cta_click', { page: PAGE, tool_version: 'emergency_fund_v1' });
    setStep('form');
  }, []);

  // A result is on screen. Only reachable through handleCalculate, so it
  // cannot fire before the visitor has done something.
  useResultShown('emergency_fund', step === 'results' && !!result);

  // Track results viewed (once when user first sees results).
  //
  // This is also the third step of the funnel. The tool is an explicit
  // landing -> form -> results machine: nothing is computed from defaults and
  // the results step is only reached through handleCalculate, which refuses to
  // advance until income and expenses are both real. So `step === 'results'`
  // with a non-null `result` is exactly "a target rendered", several fields
  // after engagement.
  useEffect(() => {
    if (step === 'results' && result && !resultsViewedRef.current) {
      resultsViewedRef.current = true;
      /**
       * Session-scoped, not per mount. The ref guarding this block re-arms on
       * every reload, so one sitting with a refresh in it reported two
       * completions — and cost per account divides by that number. Only the
       * event is gated; the siblings in this block are unchanged.
       */
      if (claimToolCompletion('emergency_fund')) {
        track('tool_completed', { tool: 'emergency_fund', run_index: nextRunIndex('emergency_fund') });
      }
      track('emergency_fund_results_viewed', {
        page: PAGE,
        tool_version: 'emergency_fund_v1',
        target_months: result.targetMonths,
        target_dollars: result.targetDollars,
        progress_pct: Math.round(result.progressPct),
      });
    }
  }, [step, result]);

  const handleCalculate = useCallback(() => {
    setError(null);
    if (!monthlyIncome.trim() || !monthlyExpenses.trim()) {
      setError('Please enter your monthly income and expenses.');
      return;
    }
    if (incomeNum <= 0 || expensesNum <= 0) {
      setError('Please enter valid numbers for income and expenses.');
      return;
    }

    track('emergency_fund_calculated', {
      page: PAGE,
      tool_version: 'emergency_fund_v1',
      target_months: result?.targetMonths ?? 0,
      target_dollars: result?.targetDollars ?? 0,
      progress_pct: Math.round(result?.progressPct ?? 0),
    });
    setStep('results');
  }, [monthlyIncome, monthlyExpenses, incomeNum, expensesNum, result]);

  const effectiveMonthlySavings = savingsRateNum > 0 ? savingsRateNum : suggestedSavings;

  /**
   * `leap_shown` has its own effect because it reports
   * `effectiveMonthlySavings`, which is declared here — below the completion
   * effect. Referencing it from up there is a use-before-declaration the
   * moment it enters a dependency array. Same guard shape, same gate: both
   * fire once, when the results step renders a real result.
   */
  const leapShownRef = useRef(false);
  useEffect(() => {
    if (step !== 'results' || !result || leapShownRef.current) return;
    leapShownRef.current = true;
    trackLeapShown({
      tool: 'emergency_fund',
      leapType: 'emergency_fund',
      leapValueUsd: effectiveMonthlySavings,
    });
  }, [step, result, effectiveMonthlySavings]);

  const announcement =
    step === 'results' && result
      ? `Target ${formatCurrency(displayTarget)}, ${displayMonths} months of expenses.` +
        (monthsToTarget !== null && monthsToTarget > 0
          ? ` About ${monthsToTarget >= 12 ? `${Math.round(monthsToTarget / 12)} years` : `${monthsToTarget} ${monthsToTarget === 1 ? 'month' : 'months'}`} to get there.`
          : '')
      : null;

  return (
    <div className="space-y-8">
      <ResultAnnouncement text={announcement} />
      {/* Step 1: Landing CTA */}
      {step === 'landing' && (
        <Card className="border-[#D1D5DB] bg-white text-center py-12 md:py-16">
          <CardContent className="space-y-6">
            <h2 className="text-2xl md:text-3xl font-bold text-[#111827]">
              How big should your emergency fund be?
            </h2>
            <p className="text-base md:text-lg text-gray-600 max-w-xl mx-auto">
              We&apos;ll estimate the right buffer for your situation based on income stability,
              expenses, and financial risk.
            </p>
            <Button
              onClick={handleFindTarget}
              className="bg-[#3F6B42] text-white hover:bg-[#3F6B42]/90 px-8 py-6 text-lg"
            >
              Find my target
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Form */}
      {step === 'form' && (
        <Card className="border-[#D1D5DB] bg-white">
          <CardHeader>
            <CardTitle className="text-xl text-[#111827]">Quick questions</CardTitle>
            <p className="text-sm text-gray-600">5–6 questions, about 30 seconds</p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="income" className="text-[#111827]">
                Monthly take-home income
              </Label>
              <Input
                id="income"
                type="number"
                placeholder="e.g. 4,200"
                value={monthlyIncome}
                onChange={(e) => {
                  setMonthlyIncome(e.target.value);
                  handleFormStart('monthly_income');
                }}
                onFocus={() => handleFormStart('monthly_income')}
                className="border-[#D1D5DB] placeholder:text-gray-400"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="expenses" className="text-[#111827]">
                Monthly essential expenses
              </Label>
              <p className="text-xs text-gray-500">
                Rent, groceries, utilities, minimum debt payments, transportation
              </p>
              <Input
                id="expenses"
                type="number"
                placeholder="e.g. 2,900"
                value={monthlyExpenses}
                onChange={(e) => {
                  setMonthlyExpenses(e.target.value);
                  handleFormStart('monthly_expenses');
                }}
                onFocus={() => handleFormStart('monthly_expenses')}
                className="border-[#D1D5DB] placeholder:text-gray-400"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="ef-stability" className="text-[#111827]">How stable is your income?</Label>
              <Select
                value={incomeStability}
                onValueChange={(v) => {
                  setIncomeStability(v as IncomeStability);
                  handleFormStart('income_stability');
                }}
              >
                <SelectTrigger
                  id="ef-stability"
                  className="border-[#D1D5DB]"
                  onFocus={() => handleFormStart('income_stability')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INCOME_STABILITY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ef-dependents" className="text-[#111827]">Do you have dependents?</Label>
              <Select
                value={hasDependents}
                onValueChange={(v) => {
                  setHasDependents(v as 'yes' | 'no');
                  handleFormStart('has_dependents');
                }}
              >
                <SelectTrigger
                  id="ef-dependents"
                  className="border-[#D1D5DB]"
                  onFocus={() => handleFormStart('has_dependents')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Yes</SelectItem>
                  <SelectItem value="no">No</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="savings" className="text-[#111827]">
                How much emergency savings do you currently have?
              </Label>
              <Input
                id="savings"
                type="number"
                placeholder="e.g. 1,200"
                value={currentSavings}
                onChange={(e) => {
                  setCurrentSavings(e.target.value);
                  handleFormStart('current_savings');
                }}
                onFocus={() => handleFormStart('current_savings')}
                className="border-[#D1D5DB] placeholder:text-gray-400"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="ef-ccdebt" className="text-[#111827]">
                Do you currently carry credit card debt month to month?
              </Label>
              <Select
                value={creditCardDebt}
                onValueChange={(v) => {
                  setCreditCardDebt(v as CreditCardDebt);
                  handleFormStart('credit_card_debt');
                }}
              >
                <SelectTrigger
                  id="ef-ccdebt"
                  className="border-[#D1D5DB]"
                  onFocus={() => handleFormStart('credit_card_debt')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CREDIT_CARD_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {error && (
              <div className="rounded-md bg-red-50 p-3 text-sm text-red-600 border border-red-200">
                {error}
              </div>
            )}

            <Button
              onClick={handleCalculate}
              className="w-full bg-[#3F6B42] text-white hover:bg-[#3F6B42]/90"
            >
              Get my target
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Results */}
      {step === 'results' && result && (
        <div className="space-y-8">
          {/* Target & Progress */}
          <Card className="border-[#D1D5DB] bg-white">
            <CardHeader>
              <CardTitle className="text-xl text-[#111827]">
                Your Emergency Fund Target
              </CardTitle>
              <p className="text-sm text-gray-600">Recommended buffer</p>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Personalized narrative recommendation */}
              <div className="rounded-lg bg-[#F0F7F0] border border-[#3F6B42]/20 p-4">
                <p className="text-sm text-[#2D4F2F] leading-relaxed">{result.recommendation}</p>
              </div>

              {hasMetTarget && (
                <div className="rounded-lg bg-green-50 border border-green-200 p-4">
                  <p className="text-sm font-semibold text-green-800 mb-1">
                    Congratulations — you&apos;ve hit your target.
                  </p>
                  <p className="text-sm text-green-700">
                    You have{' '}
                    <strong>
                      {expensesNum > 0
                        ? (savingsNum / expensesNum).toFixed(1) === '1.0'
                          ? '1 month'
                          : `${(savingsNum / expensesNum).toFixed(1)} months`
                        : 'a solid buffer'}
                    </strong>{' '}
                    of expenses saved. Keep it up — your emergency fund is in good shape.
                  </p>
                </div>
              )}
              <div className="flex flex-wrap gap-6">
                <div>
                  <p className="text-sm text-gray-500">Target months</p>
                  <p className="text-3xl font-bold text-[#111827]">
                    {displayMonths} {displayMonths === 1 ? 'month' : 'months'}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Target savings</p>
                  <p className="text-3xl font-bold text-[#3F6B42]">
                    {formatCurrency(displayTarget)}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-sm text-gray-500 mb-2">Your current position</p>
                <p className="text-lg text-[#111827]">
                  Savings today: <strong>{formatCurrency(savingsNum)}</strong>
                </p>
                <div className="mt-2 flex items-center gap-3">
                  <div className="flex-1 h-3 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#3F6B42] rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, (savingsNum / displayTarget) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="text-sm font-medium text-[#111827]">
                    {Math.round((savingsNum / displayTarget) * 100)}%
                  </span>
                </div>
              </div>

              {result.reasons.length > 0 && (
                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-sm font-medium text-[#111827] mb-2">
                    Why this is your target
                  </p>
                  <p className="text-sm text-gray-600 mb-2">
                    Your emergency fund recommendation is{' '}
                    {result.targetMonths >= 4 ? 'higher' : 'adjusted'} because:
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-sm text-gray-600">
                    {result.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          {/* The Leap */}
          <Card className="border-2 border-[#3F6B42] bg-white">
            <CardHeader>
              <CardTitle className="text-xl text-[#111827]">
                {hasMetTarget ? "You're on track" : 'Your next move'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {hasMetTarget ? (
                <>
                  <p className="text-base text-gray-700">
                    You&apos;ve reached your emergency fund target. Keep it up — maintaining this
                    buffer is just as important as building it.
                  </p>
                  <div className="rounded-lg bg-gray-50 p-4 space-y-2">
                    <p className="text-sm text-gray-700">
                      <strong>Your current fund:</strong> {formatCurrency(savingsNum)} (
                      {expensesNum > 0
                        ? (savingsNum / expensesNum).toFixed(1) === '1.0'
                          ? '1 month'
                          : `${(savingsNum / expensesNum).toFixed(1)} months`
                        : '—'}
                      {' '}of expenses)
                    </p>
                    <p className="text-sm text-gray-700">
                      <strong>Your target:</strong> {formatCurrency(displayTarget)} ({displayMonths}{' '}
                      {displayMonths === 1 ? 'month' : 'months'} of expenses)
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-base text-gray-700">
                    Save <strong>{formatCurrency(effectiveMonthlySavings)}/month</strong> toward your
                    emergency fund.
                  </p>
                  {monthsToTarget !== null && monthsToTarget > 0 && (
                    <p className="text-base text-gray-700">
                      At this pace you will reach your target in{' '}
                      <strong>
                        {monthsToTarget >= 12
                          ? `${Math.round(monthsToTarget / 12)} years`
                          : `${monthsToTarget} ${monthsToTarget === 1 ? 'month' : 'months'}`}
                      </strong>
                      .
                    </p>
                  )}
                  {firstMilestone && monthsToFirstMilestone !== null && monthsToFirstMilestone > 0 && (
                    <p className="text-sm text-gray-600">
                      But your first milestone is{' '}
                      <strong>
                        1 month of expenses ({formatCurrency(firstMilestone.targetDollars)})
                      </strong>{' '}
                      — which you could reach in{' '}
                      <strong>
                        {monthsToFirstMilestone >= 12
                          ? `${Math.round(monthsToFirstMilestone / 12)} year${Math.round(monthsToFirstMilestone / 12) > 1 ? 's' : ''}`
                          : `${monthsToFirstMilestone} ${monthsToFirstMilestone === 1 ? 'month' : 'months'}`}
                      </strong>
                      .
                    </p>
                  )}
                  <div className="pt-2">
                    <Label htmlFor="ef-monthly" className="text-sm text-gray-600">
                      Enter how much you can save per month toward your emergency fund
                    </Label>
                    <Input
                      id="ef-monthly"
                      type="number"
                      placeholder={`e.g. ${suggestedSavings}`}
                      value={monthlySavings}
                      onChange={(e) => setMonthlySavings(e.target.value)}
                      className="mt-1 w-32 border-[#D1D5DB] placeholder:text-gray-400"
                    />
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Was routed through the early-access dialog: same destination, but
              an extra click and no `tool_cta_clicked` event, so this tool never
              showed up in the funnel. Now links straight through with the
              target and monthly amount prefilled, so the number they just
              worked out becomes the goal rather than something to re-enter. */}
          <AppCta
            tool="emergency_fund"
            /* The button used to read "Get my first Leap" while the Leap was
               already on screen above it — promising the thing the reader
               already had. It carries the computed number instead, so it reads
               as a continuation of what they just worked out rather than an
               offer of it. */
            buttonLabel={`Build my ${formatCurrency(displayTarget)} buffer \u2192`}
            prefill={{
              ef_target: Math.round(displayTarget),
              ef_months: displayMonths,
              ef_current: Math.round(savingsNum),
              ef_monthly: effectiveMonthlySavings > 0 ? Math.round(effectiveMonthlySavings) : undefined,
            }}
            headline={hasMetTarget ? 'Now put the next dollar to work' : 'Want help actually getting there?'}
            body={
              hasMetTarget
                ? 'Your buffer is done. The money that was filling it is now free — where it goes next is the decision that compounds.'
                : 'Knowing the target is the easy part. WeLeap makes sure the monthly amount actually leaves your account.'
            }
            bullets={
              hasMetTarget
                ? [
                    'Your buffer tracked, so you know if it slips',
                    'The freed-up monthly amount pointed at what matters next',
                    'A savings, debt and retirement plan built around it',
                  ]
                : [
                    'Your target tracked as the balance actually grows',
                    'A plan that funds it without starving everything else',
                    'Milestones that land before the full six months do',
                  ]
            }
            image={{
              // The savings-path card, not the generic goal-confirmation one:
              // this tool's whole output is a target and a timeline, and that's
              // exactly what the app shows back.
              src: '/images/product/savings-path.jpg',
              alt: 'WeLeap savings path showing an emergency fund timeline and progress toward the target',
              width: 1400,
              height: 529,
            }}
          />

          {/* Milestone Progress */}
          <Card className="border-[#D1D5DB] bg-white">
            <CardHeader>
              <CardTitle className="text-xl text-[#111827]">Milestone progress</CardTitle>
              <p className="text-sm text-gray-600">Break the journey into stages</p>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {milestones.map((m) => {
                  const reached = savingsNum >= m.targetDollars;
                  return (
                    <div
                      key={m.months}
                      className={`flex items-center justify-between p-3 rounded-lg border ${
                        reached ? 'bg-green-50 border-green-200' : 'bg-gray-50 border-gray-200'
                      }`}
                    >
                      <div>
                        <span className="font-medium text-[#111827]">
                          {m.months} {m.months === 1 ? 'month' : 'months'}
                        </span>
                        <span className="text-gray-600 ml-2">— {m.label}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-medium text-[#111827]">
                          {formatCurrency(m.targetDollars)}
                        </span>
                        {reached && (
                          <span className="text-sm text-green-700 font-medium">✓ Reached</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Scenario Slider */}
          <Card className="border-[#D1D5DB] bg-white">
            <CardHeader>
              <CardTitle className="text-xl text-[#111827]">Explore scenarios</CardTitle>
              <p className="text-sm text-gray-600">
                See how different targets change your timeline
              </p>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <div className="flex justify-between text-sm text-gray-600">
                  <span>2 months</span>
                  <span>6 months</span>
                </div>
                <input
                  type="range"
                  aria-label="Target, in months of expenses"
                  aria-valuetext={`${displayMonths} months, ${formatCurrency(displayTarget)}`}
                  min={2}
                  max={6}
                  step={0.5}
                  value={displayMonths}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setScenarioMonths(v);
                    track('emergency_fund_scenario_slider_changed', {
                      page: PAGE,
                      tool_version: 'emergency_fund_v1',
                      scenario_months: v,
                      target_dollars: expensesNum * v,
                    });
                  }}
                  className="w-full h-2 rounded-full bg-gray-200 appearance-none cursor-pointer accent-[#3F6B42]"
                />
                <p className="text-center font-medium text-[#111827]">
                  {displayMonths} months → {formatCurrency(displayTarget)}
                </p>
              </div>
              {(() => {
                const tradeoff = SCENARIO_TRADEOFFS[displayMonths] ?? SCENARIO_TRADEOFFS[Math.round(displayMonths)];
                return tradeoff ? (
                  <div className="rounded-lg bg-gray-50 p-4">
                    <p className="text-sm text-gray-700">
                      <strong>Pros:</strong> {tradeoff.pros}
                    </p>
                    {tradeoff.cons && (
                      <p className="text-sm text-gray-600 mt-1">
                        <strong>Tradeoff:</strong> {tradeoff.cons}
                      </p>
                    )}
                  </div>
                ) : null;
              })()}
            </CardContent>
          </Card>

          <div className="flex justify-center">
            <Button
              variant="outline"
              onClick={() => {
                track('emergency_fund_recalculate_clicked', {
                  page: PAGE,
                  tool_version: 'emergency_fund_v1',
                });
                setStep('form');
                setScenarioMonths(null);
              }}
              className="border-[#D1D5DB]"
            >
              Recalculate with different inputs
            </Button>
          </div>

          <ToolFeedbackQuestionnaire
            page={PAGE}
              tool="emergency_fund"
            eventName="emergency_fund_feedback_submitted"
            question="Does this target feel realistic for you?"
            buttonLabels={{
              yes: '✅ Yes — this feels right',
              not_sure: '🤔 Not sure',
              no: "❌ Doesn't feel relevant",
            }}
            feedbackResponseMessages={{
              yes: "Great — let's build the rest of your plan.",
              not_sure: 'No worries — your full plan will show the tradeoffs and alternatives.',
              no: "Got it — your full plan will show the next best move.",
            }}
            onFeedbackSubmitted={() => {}}
          />
        </div>
      )}
    </div>
  );
}
