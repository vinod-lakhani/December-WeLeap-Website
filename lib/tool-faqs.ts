import {
  DEBT_ALLOC_PCT,
  EF_ALLOC_PCT,
  EF_TARGET_MONTHS,
  HSA_LIMIT_FAMILY,
  HSA_LIMIT_SINGLE,
  K401_EMPLOYEE_CAP,
  TAX_YEAR,
} from '@/lib/allocator/constants'
import { formatCurrency as usd } from '@/lib/rounding'
import { RENT_ANSWER, RENT_TABLE_PLACE } from '@/lib/rentSalaryTable'

/**
 * Question-and-answer copy for the calculator routes.
 *
 * One registry rather than JSX scattered across every tool page, for one specific
 * reason: `faqSchema` in lib/structured-data.ts reads this exact array, and the
 * page renders this exact array. FAQPage markup that describes questions a
 * visitor cannot see is a manual-action risk, and the only reliable way to stop
 * that happening is to make the schema and the DOM read from the same object.
 *
 * Rules for anything added here:
 *
 *  - The question has to be one people actually ask, phrased the way they ask
 *    it ("how long will it take to pay off my credit card", not "credit card
 *    amortisation explained"). Questions invented to farm schema are worse than
 *    no schema.
 *  - The answer has to stand alone. An answer engine will lift this paragraph
 *    with no page around it, so "as explained above" and "this tool" without an
 *    antecedent both fail.
 *  - Every number has to come from the calculator on that page or from a stated
 *    convention. Figures below that read like results — the 230 months, the
 *    $182,996 — were produced by running this repo's own calculation modules,
 *    not estimated.
 *  - No personalised advice. These describe how a calculation works and what
 *    the convention is; they do not tell a named person what to do.
 */

export interface FaqItem {
  q: string
  a: string
}

export const TOOL_FAQS: Record<string, readonly FaqItem[]> = {
  '/how-much-rent-can-i-afford': [
    {
      q: 'How much rent can I afford on my salary?',
      a: `A common starting point is the 30% rule: keep rent at or under 30% of income. The version worth using applies it to take-home pay rather than gross salary, because rent is paid out of what lands in your account, not out of what the offer letter says. On a $70,000 salary the gross-based version allows about $1,750 a month. This calculator applies a 28–35% band to take-home instead, which for a single filer in ${RENT_TABLE_PLACE} works out at about ${usd(RENT_ANSWER.rentLow)} to ${usd(RENT_ANSWER.rentHigh)}, and lower again with monthly debt payments.`,
    },
    {
      q: 'Is the 30% rule on gross or net income?',
      a: 'The 30% rule is conventionally quoted on gross income, and that is the version most rent calculators and many landlords use. It is a convention rather than a law or a lender requirement, and it predates the tax and student-loan picture most people under 35 are actually in. Applying 30% to take-home pay is the stricter and more realistic reading, and it is the one this calculator uses.',
    },
    {
      q: 'How much cash do I need upfront to move into an apartment?',
      a: 'Most US leases ask for first month\'s rent plus a security deposit before you get keys, and many ask for last month\'s rent as well. That means the cash you need on day one is typically two to three times the monthly rent, before you have bought a single piece of furniture. This calculator shows that upfront number next to the monthly one, because the monthly figure is the one people can afford and the upfront figure is the one that catches them out.',
    },
    {
      q: 'Should I count my bonus when working out what rent I can afford?',
      a: 'Rent is a fixed monthly obligation and a bonus is not a fixed monthly payment, so sizing rent against a bonus means committing guaranteed money against money that is discretionary for your employer. The usual approach is to size rent against base salary alone and treat any bonus as a separate decision once it actually arrives.',
    },
    {
      q: 'Do landlords use gross or net income to approve you for an apartment?',
      a: 'Gross, almost always. The common US screening rule is that your gross monthly income should be at least three times the monthly rent, and some markets — New York most visibly — use the equivalent annual version of forty times the monthly rent. Those are landlord conventions rather than legal or lending requirements, and they are more generous than a take-home-based band, so being approved for an apartment and being able to carry it comfortably are two different tests. A rent figure built on net income will normally sit below what a landlord would sign off.',
    },
    {
      q: 'Do student loans and car payments change how much rent I can afford?',
      a: 'Yes, and by more than most people expect. Monthly minimum payments come out of take-home pay before any rent percentage is applied, so they reduce the pool the band is calculated from rather than being absorbed by it. When rent is set at 28–35% of what is left, every $100 a month of minimum payments removes $28 to $35 from the rent range. A $400 monthly student loan payment therefore costs roughly $112 to $140 a month of rent budget, not $400.',
    },
    {
      q: 'What if nothing in my city is inside my rent range?',
      a: 'This is the normal outcome in expensive metros, and it means the arithmetic is working rather than failing. The levers people usually reach for are a roommate, which splits the rent line without splitting the income; a neighbourhood further out, trading rent for commuting cost and time; a smaller or older unit; or a later move-in date that gives the upfront cash more time to build. Going above the top of the band is also a choice, but it is a choice to run with no slack — which is worth making deliberately rather than by default.',
    },
  ],

  '/what-is-my-job-offer-worth': [
    {
      q: 'How do I know if a job offer is good?',
      a: 'A good offer has to clear three separate bars, and the number in the letter only speaks to one of them. Is it competitive for that role, level and location — a market-rate question that needs benchmark data from a site collecting reported salaries. Is the whole package bigger or smaller than the headline — base salary is usually only 70% to 90% of what an offer is worth, with the rest in the bonus target, the employer 401(k) match, health and HSA contributions, equity and paid time off. And what does it leave you each month where the job actually is, after that state\'s income tax and that city\'s rent. This calculator answers the second and third questions; it does not benchmark your offer against what other people in the same role are paid.',
    },
    {
      q: 'What is total compensation?',
      a: 'Total compensation is everything an employer gives you for the year, not just the salary line. It normally means base salary plus target bonus, the employer 401(k) match you would receive if you contribute enough to capture it, employer contributions to health cover or an HSA, and the annual vesting value of any equity — minus what you pay for benefits. Paid time off above the market norm has a dollar value too, though it is usually quoted separately. The gap between total compensation and base salary is the part of an offer people most often fail to price and most often fail to negotiate.',
    },
    {
      q: 'How do I work out what a job offer is actually worth?',
      a: 'Base salary is usually somewhere between 70% and 90% of what an offer is worth, so comparing two offers on base alone compares the wrong number. The full package is base salary, bonus target, employer 401(k) match, health and HSA contributions, equity, and paid time off — plus the cost of living where the job is. This calculator takes those seven inputs and turns them into one annual figure and one monthly take-home figure.',
    },
    {
      q: 'How much of my salary will I actually take home?',
      a: 'Take-home pay is your salary minus federal income tax, state income tax, and FICA — Social Security at 6.2% of wages up to an annual cap, plus Medicare at 1.45% with no cap. For most salaries in the $60,000–$150,000 range that lands somewhere between roughly 65% and 78% of gross, with the spread driven mostly by state: nine states levy no tax on wage income at all, while California and New York sit at the other end. This calculator estimates all three components for the state you pick.',
    },
    {
      q: 'Is an employer 401(k) match really worth that much?',
      a: 'A dollar-for-dollar match up to 5% of salary is a 5% raise you only receive if you contribute, and it is an immediate 100% return on the money you put in — nothing else in a normal financial life pays that. On an $80,000 salary a 5% match is $4,000 a year. Contributing below the match cap is the one situation where the money left on the table is unambiguous, which is why this calculator prices the match separately rather than folding it into a total.',
    },
    {
      q: 'How do I compare two job offers in different cities?',
      a: 'Convert both offers to monthly take-home pay in their own state, then subtract a realistic rent for each city — the same job at the same salary leaves very different amounts depending on where it is. A $120,000 offer in a state with no income tax and $1,800 rent leaves substantially more each month than $135,000 in a high-tax state with $3,200 rent. Add both offers to this calculator and it prices them side by side, taxing each in its own state and putting market rent for each city against the take-home, so the comparison is made on what is left over rather than on the headline.',
    },
    {
      q: 'Should I count equity as part of my salary?',
      a: 'Equity is compensation, but it is not the same kind of compensation as salary: it vests over time, is usually forfeited if you leave early, and in a private company it cannot be sold until an exit that may never happen. The common approach is to value public-company RSUs at their current grant value divided over the vesting schedule, and to treat private-company options as upside rather than income you can spend. This calculator counts equity in the package but keeps it on its own line, so you can see how much of an offer is paper before you plan your rent against it.',
    },
  ],

  // Was keyed '/smart-purchase-check'. The key is the route, because ToolFaq
  // and faqSchema both look up by href — it moves with the URL, unlike the
  // analytics slug.
  '/should-i-use-buy-now-pay-later': [
    {
      q: 'Should I use buy now, pay later?',
      a: 'Use it when the plan is genuinely interest-free and the cash it preserves has a specific job in the next few months — finishing an emergency fund, holding a deposit, covering a bill you already know is coming. Skip it when you can cover the purchase outright and that money would otherwise sit idle, because the split then buys you nothing and adds four payment dates you have to not miss. The thing that makes it expensive is never the headline rate on an interest-free plan; it is the late fee and the credit consequence when one payment slips. This calculator compares splitting the payment against paying cash, taking a monthly plan and waiting, using the price, the cash you can actually reach and what you have spare in a normal month.',
    },
    {
      q: 'Is 0% financing actually free?',
      a: 'A genuine 0% offer costs nothing in interest, so the money question is what the cash it frees up is doing instead. If that cash sits in a checking account, splitting the payment gains you nothing and adds four payment dates you have to not miss. If it is finishing an emergency fund or covering a deposit you need next month, the 0% offer is doing real work. The cost of 0% financing is not interest — it is the late fee and the credit damage if one payment slips.',
    },
    {
      q: 'Should I pay cash or use buy now, pay later?',
      a: 'The deciding factor is what share of your reachable cash the purchase takes, not the price on the tag. A $900 purchase against $12,000 of savings is a rounding error and the simplest option wins; the same $900 against $2,000 is most of your buffer, and an interest-free split is worth the admin to avoid emptying it. This calculator draws that line at 15% of your cash when you are still building an emergency fund, paying down high-interest debt or saving for something specific, and at 35% when your emergency fund is already set. Below the line it says pay cash, because financing a purchase to earn a few dollars of savings interest is technically correct and practically pointless.',
    },
    {
      q: 'Is pay in 4 better than a monthly payment plan?',
      a: 'They are different commitments, and comparing them on the monthly figure hides that. Pay in 4 splits the price into four equal instalments a fortnight apart, so it is done in eight weeks and a quarter of the money leaves today — on a $900 purchase that is $225 now and $225 every two weeks. A monthly plan takes nothing today and spreads the price over its full term, which is longer, usually involves a credit check, and costs the sticker price plus interest unless the APR is genuinely 0%. Shorter and interest-free is the easier commitment to finish; longer and interest-bearing is the one that outlasts your enthusiasm for the thing you bought.',
    },
    {
      q: 'Should I buy this now or wait?',
      a: 'Wait when buying it now would set back something that matters more, and the two clearest versions of that are having no funding route that fits and being mid-way through clearing expensive debt. If neither the cash is there nor the repayments fit inside your normal monthly surplus, every option on offer is a stretch rather than a choice. If you are paying down a high-interest balance and cannot cover the purchase outright, adding a second commitment slows the first one down, and the delay costs nothing but time. Waiting also has a diagnostic use that no calculator can price: things you still want in a month are a different category from things you wanted for an evening.',
    },
    {
      q: 'Does buy now, pay later affect your credit score?',
      a: 'It depends on the provider and the plan. Some pay-in-4 providers report nothing to the credit bureaus, some report only missed payments, and longer monthly plans are more likely to be reported as instalment loans and to involve a hard credit check. Because the treatment varies by provider and has been changing, check the specific plan\'s terms rather than assuming — and note that a missed payment is the case that reliably causes damage across all of them.',
    },
    {
      q: 'How do I know if I can afford something?',
      a: 'Affording something is not the same as having the money in your account today. The test that matters is whether the purchase still leaves your essential expenses covered, your existing commitments paid, and whatever you were saving toward still on track. A purchase you can technically cover but that empties the buffer you rely on is a purchase you cannot afford yet — which is why "wait" is a real answer here and not a polite decline.',
    },
  ],

  '/credit-card-payoff': [
    {
      q: 'How long will it take to pay off my credit card?',
      a: 'On minimum payments alone it takes far longer than most people expect. Running $5,000 at 22% APR through this calculator, with the typical minimum of 1% of the balance plus that month\'s interest, gives about 230 months — roughly 19 years — and about $8,100 in interest. Adding $100 a month on top cuts it to about 40 months and around $1,767 in interest. The extra payment, not the balance, is what decides the timeline.',
    },
    {
      q: 'Why does my credit card balance barely go down?',
      a: 'Because a minimum payment is designed to cover that month\'s interest plus about 1% of the balance, so most of what you pay is rent on the debt rather than repayment of it. At 22% APR a $5,000 balance accrues roughly $92 in interest in the first month, and a minimum payment of about $142 puts only $50 against the balance. Anything you pay above the minimum goes entirely to principal, which is why small extra payments have a disproportionate effect.',
    },
    {
      q: 'Is it better to pay off the smallest balance or the highest interest rate first?',
      a: 'Paying the highest APR first — the avalanche method — costs the least in total interest, and is the mathematically optimal order. Paying the smallest balance first — the snowball method — clears individual cards sooner and is easier for many people to stick with. This calculator uses avalanche: your extra payment goes to the card with the highest APR. Worth knowing that the cheapest order is not always the fastest one, because clearing a small card early also removes its minimum payment — so the method you actually keep doing beats the one that is optimal on paper.',
    },
    {
      q: 'Is a balance transfer worth it?',
      a: 'A 0% balance transfer stops interest accruing for the promotional period, typically 12 to 21 months, in exchange for a transfer fee of usually 3% to 5% of the amount moved. It is worth it when you will clear most of the balance inside the promotional window, because the fee is a one-off and the interest you avoid is recurring. It backfires when the balance is still there when the promotional rate ends and the card reverts to a standard APR, or when the cleared card gets used again.',
    },
    {
      q: 'What happens to that money once the card is paid off?',
      a: 'The payment does not disappear — it becomes the largest reliable monthly surplus most people ever get, arriving all at once. The moment a card clears is the single easiest time to redirect money, because the cash flow is already gone from your budget and nothing feels lost. This calculator shows the freed-up payment as its own figure for that reason.',
    },
    {
      q: 'How much extra should I pay on my credit card each month?',
      a: 'The arithmetic works better backwards from a date than forwards from an amount. Running $5,000 at 22% APR through this calculator, clearing it inside three years takes about $113 a month on top of the minimum, two years takes about $182, and one year takes about $389. The early dollars do most of the work: going from nothing extra to $10 a month cuts the term from about 230 months to 150 and removes roughly $2,350 of interest, while going from $100 to $150 cuts it from 40 months to 29 and removes about $473 — five times the money for a fifth of the effect. The projection assumes the extra arrives every month until the balance is gone, so the figure worth entering is one that survives a bad month.',
    },
    {
      q: 'Why is it taking longer to pay off my card than the calculator says?',
      a: 'Usually because the balance has not stopped moving. A payoff projection holds a balance and an APR fixed and assumes nothing new is charged to the card, so any spending after you run it restarts part of the timeline, and annual or late fees are added to the balance without appearing in the projection. The other common causes are a promotional 0% rate ending and the balance reverting to a standard APR, and a variable APR rising. A payoff date is a projection from the numbers entered, not a schedule an issuer has agreed to — your statement is the authority on the minimum payment and the rate you are actually being charged.',
    },
  ],

  /**
   * Figures below were produced by lib/internship/calculation.ts with 2026
   * federal brackets and the standard deduction: $25/hr, 40 hours, 12 weeks.
   */
  '/what-is-my-internship-offer-worth': [
    {
      q: 'How do I compare two internship offers?',
      a: 'Start from what each one leaves after housing for the term, not from the hourly rate. An hourly rate, a monthly stipend and a lump sum are three shapes of the same thing — pay for the weeks you work — so first put them on the same footing: rate times hours times weeks, stipend times months, or the lump as given. Then take off what payroll withholds, then take off rent for the term in that city, unless the employer houses you. The number that is left is the one that decides how the summer feels, and it is common for the offer with the higher rate to come out behind once a more expensive city is in the picture.',
    },
    {
      q: 'What is $25 an hour for a 12-week internship worth?',
      a: 'At 40 hours a week, $25 an hour is $12,000 for a 12-week term. Payroll will withhold roughly $1,850 of that — about $920 in Social Security and Medicare, which is final, and about $940 in federal tax, most of which comes back at filing because $12,000 on its own is below the standard deduction. So about $10,150 lands in your account across the term, and a further $900 or so arrives after you file. In a state with income tax both figures move a little.',
    },
    {
      q: 'Why does an internship paycheck have so much tax taken out?',
      a: 'Because withholding tables assume each paycheck\'s rate continues for the whole year. $25 an hour for 40 hours is treated as though you earn $52,000 a year, and taxed accordingly, even though you will earn it for twelve weeks. The money is not lost — it is a prepayment, and the difference between what was withheld and what you actually owe comes back as a refund when you file. Social Security and Medicare are the exception: those are charged on every dollar and are not refunded.',
    },
    {
      q: 'Is an internship housing stipend taxable?',
      a: 'A housing stipend paid to you in cash is wages, and it is taxed and reported like the rest of your pay. The same applies to a relocation or travel allowance, which stopped being tax-free in 2018. Housing the employer provides directly is different in form, though it is often a taxable benefit as well. The practical point is that a $1,500-a-month stipend adds about $4,150 to taxable income over twelve weeks, not $4,150 of free rent.',
    },
    {
      q: 'How much rent can I afford on an internship salary?',
      a: 'The honest answer is that internship housing is a cash-flow question rather than an affordability ratio. You need the deposit and first month\'s rent before the first paycheck arrives, which is usually two to three weeks in, so the number to check first is whether you have roughly two months\' rent available up front. After that, take the term\'s take-home, subtract rent for the term, and the remainder is what the summer actually leaves you. Market rents quoted for a city are for year-long leases; summer sublets and furnished short-term places can be cheaper or dearer.',
    },
    {
      q: 'Should I annualise my internship pay to compare it with a full-time offer?',
      a: 'Only as a rough comparison, and knowing what it hides. Multiplying an hourly rate by 2,080 hours — $45 an hour becomes $93,600 — is how recruiters make an internship sound like a salary, but an intern is paid for the weeks worked, with no paid holiday, no benefits, no match and no job at the end unless one is offered. The annualised figure is useful for one thing: holding an hourly offer up against a salaried one on the same scale. It is not what you will earn.',
    },
    {
      q: 'Do interns pay Social Security and Medicare tax?',
      a: 'Almost always, yes. FICA is charged at 7.65% on every dollar of wages from the first one, with no deduction and no refund, and it applies to interns at ordinary employers. The one exception is a student working for the school they are enrolled at, which has its own rule. On $12,000 for a term that is about $920 you will not see again, which is why take-home for an internship is lower than people expect even when the income tax on it is close to zero.',
    },
    {
      q: 'Should I contribute to a 401(k) during an internship?',
      a: 'If the internship offers a match and you can join during the term, usually yes — up to the match cap, and no further unless you have money to spare. At $30 an hour for twelve weeks, putting in 5% of pay is $720; a dollar-for-dollar match up to 5% adds another $720. Because the contribution is taken before income tax, what lands in your account drops by less than the $720 you put in — about $634 in Texas. Left invested at 7% a year, that one summer is roughly $21,500 forty years later. Two things to check first: some plans make new hires wait before they can join, and many vest the match over years, so leaving after the summer can mean forfeiting it. What you put in yourself is always yours.',
    },
    {
      q: 'How many weeks is a typical internship or co-op?',
      a: 'A summer internship is usually ten to twelve weeks; a co-op is commonly a full academic term, around sixteen weeks, sometimes longer. The length matters more than it looks because rent is charged by the month while pay is earned by the week, so a sixteen-week term carries roughly 3.7 months of rent against twelve weeks\' worth of 2.8. Put the actual number of weeks in your offer letter rather than a guess.',
    },
  ],
  '/first-student-loan-payment': [
    {
      q: 'When does my student loan grace period end?',
      a: 'Federal loans give most borrowers six months after leaving school, so a May graduate is usually due their first payment in November and a December graduate in June. The date is set by when you dropped below half-time enrolment rather than by your graduation ceremony, and your servicer is the authority on it. The useful thing to know is that the grace period ending is not a notification you can rely on receiving: servicers change, addresses go stale, and the first payment is due whether or not the reminder reached you.',
    },
    {
      q: 'What will my first student loan payment be?',
      a: 'Unless you choose otherwise, you are placed on the standard ten-year plan, and the payment is the amount that clears the balance in 120 months at your interest rate. On $30,000 at 6.5% that is about $341 a month. The figure this tool shows is that calculation, which is also the answer to "what happens if I do nothing" — the situation most borrowers are actually in during the weeks before the first payment.',
    },
    {
      q: 'Should I pay extra on my student loans or contribute to my 401(k)?',
      a: 'If your employer matches, the match comes first. A dollar-for-dollar match is an immediate 100% return, which no loan interest rate competes with, and it is only paid in the months you contribute. Below roughly 10% interest, the usual order is: capture the full match, build a small cash cushion, then send extra at the loan. Above 10% the loan moves ahead of anything optional. Most federal undergraduate loans sit well under that line, which is why the common instinct to cut retirement contributions to attack a 6% loan is usually the wrong trade.',
    },
    {
      q: 'Why is the payment bigger than I expected as a share of my paycheck?',
      a: 'Because a loan payment comes out of take-home rather than salary. A $60,000 salary is about $5,000 a month gross, but roughly $4,000 after federal tax, FICA and state tax, so a $341 payment is closer to 9% of what actually lands than the 7% it looks like against gross. That gap is the reason this tool shows the paycheck before and after rather than the payment on its own.',
    },
    {
      q: 'Does this cover income-driven repayment plans?',
      a: 'Not yet, and deliberately. Federal repayment plans changed under 2025 legislation and the plans a new borrower can enrol in differ from what most calculators still assume. Quoting a plan name or a payment formula that is out of date would be worse than not offering the comparison, so this tool prices the standard plan only and says so. Check studentaid.gov for what you can currently enrol in.',
    },
    {
      q: 'How long does the standard student loan repayment plan take?',
      a: 'Ten years — 120 monthly payments — which is the default federal repayment term and what this calculator models unless you are on something else. It is worth knowing that is an assumption rather than a fact about your loan: income-driven plans run longer and cost more in total interest, and refinancing privately can shorten or extend it. The payment shown here is what a ten-year standard schedule requires on the balance and rate you entered.',
    },
    {
      q: 'How much interest will I pay in total on my student loans?',
      a: 'On a standard ten-year schedule the total is your monthly payment multiplied by 120, minus the amount you originally borrowed — which is the figure this calculator shows alongside the payment. It is usually larger than people expect, because the early payments are mostly interest. Every extra dollar sent above the required payment reduces that total, and reduces it more the earlier it is sent, since it removes principal that would otherwise accrue interest for the remaining years.',
    },
  ],

  '/first-paycheck-setup': [
    {
      q: 'How much should I contribute to my 401(k) at my first job?',
      a: 'At least enough to capture the full employer match, and that number is set by your employer rather than by any rule of thumb. A match is money your employer adds only in the months you contribute, and it is not paid retroactively for the months you skipped, so the cost of waiting is permanent rather than delayed. Above the match, how much to contribute depends on high-interest debt, whether you have a cash buffer, and whether an HSA is available — a wider question than this tool answers.',
    },
    {
      q: 'Roth or traditional 401(k) when I am starting out?',
      a: 'It turns on the tax bracket you land in after your contributions come out. Below the 22% bracket, Roth is usually stronger: you are probably paying the lowest rate you will ever pay, so paying it now and taking qualified withdrawals tax-free later is the better trade. At 22% and above, the deduction today usually wins. Your contributions themselves can move you across that line, which is why this tool reads the bracket after them rather than before.',
    },
    {
      q: 'How long do I have to enrol in benefits at a new job?',
      a: 'Usually about 30 days from your start date, but plans set their own windows and some are as short as two weeks. Miss it and the next guaranteed chance is open enrolment in the autumn, which can be most of a year away. The one exception is often the 401(k): many plans let you change your contribution at any time even when health elections are locked, so it is worth asking HR specifically about that rather than assuming everything is closed.',
    },
    {
      q: 'Should I pick the high-deductible plan to get the HSA?',
      a: 'An HSA is the only account that is untaxed going in, untaxed as it grows, and untaxed coming out for medical costs — and a payroll contribution also escapes FICA, which a 401(k) contribution does not. That makes a dollar into an HSA cheaper than a dollar into a 401(k). It is the right call if you are healthy and could cover the deductible from savings. If you have ongoing prescriptions or expect a procedure, the lower-deductible plan is often cheaper overall despite the worse tax treatment.',
    },
    {
      q: 'Why do I need my benefits guide and not just my offer letter?',
      a: 'The offer letter almost never contains the numbers that matter here. Across the real offer letters we tested, every one stated the salary and the work state, and none stated the 401(k) match formula, the HSA contribution or the health premium. Those live in the benefits guide, typically around page 30. That is the document this tool reads for you.',
    },
    {
      q: 'How much will my take-home pay actually drop if I contribute?',
      a: 'By less than you contribute, because a traditional 401(k) contribution comes out before income tax is calculated. A dollar into the plan reduces take-home by less than a dollar — how much less depends on your marginal rate. This calculator shows both figures side by side for exactly that reason: what goes into the account per paycheck, and what it costs you out of take-home once the tax saving is counted. The gap between those two numbers is the part people most often do not expect, and it is usually the reason a contribution that looked unaffordable turns out not to be.',
    },
    {
      q: 'What is the difference between an HSA and an FSA?',
      a: 'An HSA is attached to a qualifying high-deductible health plan, the money is yours permanently, it rolls over every year, it moves with you when you change jobs, and it can be invested. An FSA is offered regardless of plan type, is owned by the employer arrangement rather than by you, is generally forfeited if unspent by the end of the plan year beyond a small carryover, and does not follow you to a new job. Both reduce taxable income. This calculator covers the HSA case, because that is the one tied to a plan choice you are making during enrolment.',
    },
  ],
  '/whats-my-money-age': [
    {
      q: 'What is a money age?',
      a: 'It is the age at which a reference saver would have held what you hold. That reference saver starts work at 22, earns less than you do early on and grows into your current salary by your current age, saves 12.1% of their pay every year, and earns 5% a year above inflation. If your money age is 31 and you are 24, it means someone on that path would have been 31 before they had what you have. The number is built from two things only: what you have saved, and what share of your pay you are putting away.',
    },
    {
      q: 'Is a higher money age good or bad?',
      a: 'Higher is better, which is the opposite of every other age-style metric like fitness age or lung age. That is why this tool leads with the gap rather than the age itself: being seven years ahead is the useful fact, and the raw number 31 tells you nothing on its own. If your money age is below your real age you are behind the reference saver, and the size of that gap is what the tool is actually for.',
    },
    {
      q: 'How is money age calculated?',
      a: 'Two terms, both in years, added together. The first asks how far up the reference saver\u2019s accumulation curve your savings sit \u2014 it is the age at which their balance equals yours. The second is a credit or debit for saving above or below the reference rate of 12.1%, capped at ten years in either direction so a single estimated input cannot dominate. The reference rate is the average total contribution rate, employee plus employer, from Vanguard\u2019s How America Saves 2026, covering roughly five million retirement plan participants.',
    },
    {
      q: 'What raises your money age fastest?',
      a: 'Raising the share of your pay that you save, because that term responds immediately while savings take time to compound. Capturing an employer match is the fastest version of this: the employer\u2019s contribution counts toward your savings rate the same as your own, so a dollar-for-dollar match up to 5% moves the number roughly twice as far as increasing your own contribution alone. Paying off a credit card balance also helps directly, because the balance is subtracted from what you hold before the calculation runs.',
    },
    {
      q: 'Why does my money age go down when I get a raise?',
      a: 'Because the bar is set as a share of what you earn, not as a fixed dollar figure. A bigger salary means the reference saver is putting away more each year, so they reach any given balance sooner \u2014 and your savings represent fewer of their years. This is intentional: it is measuring you against your own earning power rather than against a flat national number. It does mean a pay rise, on its own, moves the number the wrong way even though nothing about your saving has changed.',
    },
    {
      q: 'Can my money age be younger than my real age?',
      a: 'Yes, and that is the outcome the calculation is built to surface. Money age is not a restatement of how old you are — it is where your savings sit against a reference path for your income, expressed in years. Save at a rate ahead of that path and the result lands below your actual age; save behind it and the result lands above. Someone of 27 can come out at 24, and someone of 27 can come out at 35.',
    },
    {
      q: 'Why does the calculation start at 22?',
      a: 'Twenty-two is the reference path\u2019s starting point \u2014 the age it assumes a career and the first savings begin. It is an assumption rather than a measured fact, and it is worth knowing because it anchors everything else: the model measures your position against that path rather than against other people your age. The adjustment for your savings rate is also capped at ten years in either direction, so an unusually high or low rate moves the answer by at most a decade. Neither of those is visible from the result on its own.',
    },
  ],
  '/how-much-emergency-fund-do-i-need': [
    {
      q: 'How much should I have in my emergency fund?',
      a: 'The conventional answer is three to six months of expenses, but that range is wide enough to be useless on its own and the right end of it depends on how predictable your income is. A salaried employee with stable pay and no dependants sits near the bottom of the range; someone freelancing, or supporting other people, or spending most of their income on essentials, sits near the top. This calculator starts everyone at three months and adjusts up from there based on income stability, expense pressure, dependants and credit card debt, then caps the answer at six months.',
    },
    {
      q: 'Is three months of expenses enough?',
      a: 'Three months is enough for most people with a stable salary, no dependants, and essential expenses well under two-thirds of their income — it covers the common shocks, which are a car repair or a medical bill rather than a year of unemployment. It is not enough if your income varies month to month, if other people depend on it, or if your essentials already consume most of what you earn, because those are exactly the situations where a gap takes longest to close.',
    },
    {
      q: 'Should my emergency fund cover my income or my expenses?',
      a: 'Expenses, and specifically essential expenses — rent, utilities, groceries, insurance, minimum debt payments and transport. Sizing the fund against income means saving for a version of your life that includes discretionary spending you would cut immediately in an actual emergency, which usually inflates the target by a third or more and makes it feel unreachable.',
    },
    {
      q: 'Should I build an emergency fund or pay off debt first?',
      a: 'The sequence most planning frameworks use is a small starter buffer first, then high-interest debt, then the rest of the fund. The reasoning is that a 22% credit card costs more than almost any savings account pays, so debt should win — but with no buffer at all, the next unexpected expense goes straight back on the card and the balance never falls. A one-month cushion is usually enough to break that loop.',
    },
    {
      q: 'Where should I keep my emergency fund?',
      a: 'Somewhere you can reach within a day or two and where the balance does not move — that generally means a savings account separate from the one you spend from, not an investment account. The purpose of this money is availability rather than return, and money invested in the market can be worth less exactly when you need it, because job losses and market falls tend to arrive together.',
    },
    {
      q: 'What counts as an emergency?',
      a: 'An expense that is unexpected, necessary and urgent — all three at once. A car repair that stops you getting to work, an insurance excess after an accident, a medical bill, a flight home for a family crisis, or the weeks between one job and the next. A holiday is none of the three. An annual insurance premium or a known car service is necessary but not unexpected, so it belongs in a separate pot you top up monthly rather than in the emergency fund. The distinction is what keeps the fund intact: a buffer that gets drained for predictable costs is never there for the unpredictable one.',
    },
    {
      q: 'How long does it take to build an emergency fund?',
      a: 'It is the gap between what you have and your target, divided by what you can put aside each month — and for most people that is a project measured in years rather than months. If your essentials are $2,900 and your target is four months, the full figure is $11,600; at $300 a month from a standing start that is 39 months. The first milestone, one month of expenses, arrives in 10. This calculator reports both dates separately for that reason, and suggests a monthly amount of 10% of whatever is left after your essentials, rounded to the nearest $25, if you do not have a figure in mind.',
    },
  ],

  // Was keyed '/net-worth-impact'. The key is the route, because ToolFaq and
  // faqSchema both look up by href — it moves with the URL, unlike the
  // analytics slug.
  '/what-is-saving-monthly-worth': [
    {
      q: 'How much will saving $150 a month be worth?',
      a: 'Invested consistently at an assumed 7% real return, $150 a month comes to roughly $1,859 after one year, about $25,963 after ten years, and about $182,996 after thirty — of which about $129,000 is growth rather than the $54,000 you paid in. The gap between the ten-year and thirty-year figures is the entire argument for starting early: the last decade contributes more than the first two combined. Held as cash instead, the same $150 a month is $1,800, $18,000 and $54,000 — the deposits and nothing more. These are this calculator\'s own figures, and they assume the contribution never stops and the return arrives smoothly, which no real market does.',
    },
    {
      q: 'Is saving a small amount each month worth it?',
      a: 'Small amounts do most of their work through time rather than size, so the answer depends far more on how long the money is left alone than on how much it is. At an assumed 7% real return, $25 a month is about $4,327 after ten years and about $30,499 after thirty; $50 a month is about $8,654 and about $60,999. Both end up several times what was paid in. Starting ten years later is what costs: $25 a month for twenty years is about $13,023, so a third less contributed produces well under half the result. The version of this that is genuinely not worth it is a small amount saved while a credit card at 20%-plus is running, because the interest on that balance is larger and guaranteed.',
    },
    {
      q: 'Why do you use 7%?',
      a: '7% is used here as a long-run real (inflation-adjusted) return for a diversified stock portfolio, which is the convention most retirement projections use. It is a planning assumption, not a prediction and not a product being offered: no single year looks like 7%, and any thirty-year window can land meaningfully above or below it. A projection is only ever as good as its rate, so treat the output as a sense of scale rather than a number to plan a specific date around.',
    },
    {
      q: 'Are these figures adjusted for inflation?',
      a: 'Yes. The 7% used here is a real return, meaning inflation has already been taken out of it, so the results are expressed in today\'s purchasing power rather than in the larger dollar figure that would show on a statement decades from now. That is why you should not subtract inflation from these numbers a second time — and why a projection built on a nominal rate of 9% or 10% will look bigger while describing the same outcome.',
    },
    {
      q: 'What about market crashes?',
      a: 'This calculator smooths growth into one steady rate, so it does not show the drawdowns a real thirty-year period contains — and every thirty-year period contains several. What it is useful for is direction and magnitude: whether a change is worth thousands or hundreds of thousands. What it cannot tell you is what your balance will be on a particular date, because sequence of returns matters enormously and is unknowable in advance.',
    },
    {
      q: 'Is it better to invest, save cash, or pay off debt?',
      a: 'It depends on the rate attached to each, and only one of the three rates is certain. Paying off a balance at 22% APR avoids 22% guaranteed, which beats an expected 7% from investing precisely because it is not an expectation; cash earning nothing loses value to inflation but is the only one of the three available on the day you need it. That is the usual ordering: a small cash buffer first, then high-interest debt, then investing. This calculator models all three separately — compound growth for investing, deposits only for cash, and interest avoided for debt — so one monthly amount can be compared across them. The debt figure is a rough estimate rather than a payoff schedule, and it overstates long horizons, because a real balance eventually clears and stops charging interest.',
    },
    {
      q: 'Is this financial advice?',
      a: 'No. This is an educational calculator that shows how one monthly change compounds over time using figures you enter yourself. WeLeap is not a registered investment adviser and does not provide personalized investment advice. For guidance specific to your situation, speak to a licensed financial professional.',
    },
  ],

  '/how-should-i-split-my-paycheck': [
    {
      q: 'What order should I put my money in?',
      a: 'The widely used ordering is: contribute enough to your 401(k) to capture the full employer match, build a small emergency buffer, clear high-interest debt, then fill tax-advantaged accounts such as an HSA and the rest of your retirement contribution, and invest the remainder. The logic is rate of return: an employer match is an immediate 100% return, a 22% credit card is a guaranteed 22%, and the stock market historically returns around 7% real — so the order follows the numbers rather than preference. This tool applies that ordering to your salary, state and current contributions.',
    },
    {
      q: 'How much of my paycheck should go to savings?',
      a: 'Rather than a fixed percentage, the more useful figure is your monthly surplus — take-home pay after tax and contributions, minus essential expenses — because that is the money actually available to direct. This tool works out that surplus, then routes 40% of it toward your safety buffer until the buffer is funded, 40% of what remains to high-interest debt while any exists, and splits the rest between retirement and general investing. Percentages of gross salary ignore the fact that two people on the same salary in different states and different rents have very different amounts to work with.',
    },
    {
      q: 'How much should I contribute to my 401(k)?',
      a: `At minimum, enough to receive your full employer match — contributing below the match cap forfeits money your employer has already budgeted for you. Beyond that the answer is bounded by the IRS employee deferral limit, which this tool applies at the ${TAX_YEAR} figure of $${K401_EMPLOYEE_CAP.toLocaleString('en-US')}. Between those two points the right number depends on what else your money has to do, which is what this tool is working out.`,
    },
    {
      q: 'What is an HSA and should I use one?',
      a: `A Health Savings Account is available if you are enrolled in a qualifying high-deductible health plan, and it is the only US account that is untaxed on the way in, untaxed while it grows, and untaxed on the way out when used for qualified medical expenses. That triple treatment is why it sits high in the ordering — above general investing and, for many people, above additional retirement contributions beyond the match. The ${TAX_YEAR} contribution limits this tool uses are $${HSA_LIMIT_SINGLE.toLocaleString('en-US')} for self-only coverage and $${HSA_LIMIT_FAMILY.toLocaleString('en-US')} for family coverage.`,
    },
    {
      q: 'What if my employer does not offer a 401(k) match?',
      a: `Then the first step of the order simply does not apply to you, and the sequence starts at the safety buffer instead. The match sits at the front only because a dollar-for-dollar match is an immediate 100% return on the money you put in, and nothing else available to a normal earner pays that. With no match on offer there is nothing to capture, so there is no reason to prioritize retirement contributions above a buffer or above high-interest debt — a card at 22% APR is a guaranteed 22% return, which beats any expected market return. The rest of the order is unchanged.`,
    },
    {
      q: 'Should I save or pay off debt first?',
      a: `Both, in a fixed proportion, and in that order. This tool routes ${EF_ALLOC_PCT * 100}% of your monthly surplus to a ${EF_TARGET_MONTHS}-month safety buffer until it is funded, then ${DEBT_ALLOC_PCT * 100}% of what remains at high-interest debt while any high-APR balance exists. The buffer comes first not because it earns more — it earns far less than clearing a 22% card — but because with no buffer at all the next unexpected expense goes back onto the card and undoes the debt payment you just made. Once the buffer is funded that step switches off and more of the surplus flows to the debt.`,
    },
    {
      q: 'Does WeLeap move my money for me?',
      a: 'No. WeLeap shows the move and the arithmetic behind it, and you decide whether it happens — nothing is automatic and nothing is executed on your behalf. WeLeap connects to accounts through Plaid with read-only access and is not a registered investment adviser.',
    },
  ],
}

/** FAQ content for a route, or undefined where the page has none. */
export function faqsByHref(href: string): readonly FaqItem[] | undefined {
  return TOOL_FAQS[href]
}
