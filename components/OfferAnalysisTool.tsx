'use client';

/**
 * OfferAnalysisTool
 * Full offer letter breakdown — all 7 numbers, live take-home, 40-yr wealth impact.
 * On CTA: encodes key fields as URL params and redirects to the WeLeap app.
 */

import { US_STATES_NAMED as US_STATES } from '@/lib/states';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { track } from '@/lib/analytics';
import { nextRunIndex } from '@/lib/run-index';
import { trackLeapShown } from '@/lib/leap-shown';
import { calculateMarketRentRange, compareMarketToSafe } from '@/lib/zoriClient';
import { appLink } from '@/lib/app-link';
import { OfferShareCard } from '@/components/OfferShareCard';
import { ToolFeedbackQuestionnaire } from '@/components/ToolFeedbackQuestionnaire';
import {
  buildOfferClaim,
  buildOfferCompareClaim,
  encodeOfferClaim,
  offerClaimHeadline,
} from '@/lib/share/offerClaim';
import { useCountReveal } from '@/lib/feedback-reveal';
import { claimToolCompletion, useResultShown } from '@/lib/tool-funnel';
import { localTaxAnnual } from '@/lib/localTax';
import { STANDARD_DEDUCTION_2026_SINGLE } from '@/lib/firstPaycheck/constants';
import { cn } from '@/lib/utils';
import { TermQuestion, TermSummary } from '@/components/TermQuestion';
import { computeOfferValue, EMPTY_OFFER_VALUE, MARKET_PTO_DAYS, type OfferInputs, type TaxResult, enteredOfferInputs, enteredPackageParts } from '@/lib/offer/calculate';
import { compareOffers, type OfferSide } from '@/lib/offer/compare';
import { computeLevers } from '@/lib/offer/levers';
import { EXAMPLE } from '@/lib/offer/example';
import { OfferCampaignHero } from '@/components/OfferCampaignHero';
import { OfferLevers } from '@/components/OfferLevers';
import { OfferCompare } from '@/components/OfferCompare';
import { ExplainRow } from '@/components/ExplainRow';
import { publishOfferFigures } from '@/lib/offer/liveFigures';
import { OfferLetterUpload, type DocKind } from '@/components/OfferLetterUpload';
import { trackDocFieldEdited, trackDocConfirmed, type DocClass } from '@/lib/offer-parse/doc-analytics';
import type { ParsedOffer } from '@/lib/offer-parse/fields';

// ── Constants ─────────────────────────────────────────────────────────────────

const NO_INCOME_TAX_STATES = new Set(['AK', 'FL', 'NV', 'NH', 'SD', 'TN', 'TX', 'WA', 'WY']);

// US_STATES (code + name) lives in lib/states.ts, shared with the internship tool.



const fc = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(Math.round(Math.abs(n)));

// ── Section wrapper ────────────────────────────────────────────────────────────

function Section({ num, title, subtitle, annualValue, example, children }: {
  num: number; title: string; subtitle: string; annualValue?: number | null;
  /**
   * True when this section's total is derived entirely from figures nobody has
   * confirmed. Greying the input alone was not enough: a muted "100" above a
   * solid green "$9,000 per year" leaves the loudest number on the card still
   * asserting the guess, and that number is the one people read.
   */
  example?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden mb-3">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-full bg-[#386641] text-white text-xs font-bold flex items-center justify-center shrink-0">
            {num}
          </div>
          <div>
            <div className="text-sm font-bold text-gray-900">{title}</div>
            <div className="text-xs text-gray-500 mt-0.5">{subtitle}</div>
          </div>
        </div>
        {annualValue != null && annualValue > 0 && (
          <div className="text-right shrink-0">
            <div className="text-xs text-gray-500">{example ? 'per year, example' : 'per year'}</div>
            <div className={cn('text-base font-extrabold', example ? 'text-gray-500' : 'text-[#386641]')}>
              {fc(annualValue)}
            </div>
          </div>
        )}
      </div>
      <div className="px-5 py-5">{children}</div>
    </div>
  );
}

/**
 * Says where a value came from, once a letter has been uploaded.
 *
 * Both states matter, and the second one is the important one. Before upload
 * existed, the defaults on this form were plainly the calculator's own
 * assumptions — nobody had told it anything. After an upload the frame
 * changes: the user has handed over their letter and now reads the whole form
 * as a description of it. An unlabelled 401(k) match sitting at 100%/6% is
 * then not a default, it is an implied quotation, and the user has no way to
 * tell it apart from the salary we genuinely read.
 *
 * So every field gets a label after an upload, including the ones we could not
 * find. `title` carries the source sentence for the ones we could — the
 * cheapest surface that survives keyboard and screen-reader use.
 */
type DocLabel = 'letter' | 'benefits guide' | 'documents'

function FieldSource({
  src,
  uploaded,
  doc,
}: {
  src?: { quote: string; doc: DocLabel }
  uploaded: boolean
  doc?: DocLabel
}) {
  if (src) {
    return (
      <span
        title={src.quote}
        className="ml-2 cursor-help rounded-full bg-[#386641]/10 px-2 py-0.5 align-middle text-[10.5px] font-bold uppercase tracking-wide text-[#386641]"
      >
        from your {src.doc}
      </span>
    );
  }
  if (!uploaded) return null;
  return (
    <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 align-middle text-[10.5px] font-bold uppercase tracking-wide text-gray-500">
      not in your {doc ?? 'letter'}
    </span>
  );
}

/**
 * What the form still needs after a letter has been read, named out loud.
 *
 * A label on a field only speaks to someone already looking at that field.
 * Most offer letters are silent on the terms that move the number most — across
 * four real ones, none stated a 401(k) match — so after an upload the majority
 * of the package is still unknown, and saying so quietly next to twelve inputs
 * is not saying it. This asks.
 *
 * Ordered by how much each one is worth, not by where it sits on the form.
 */
const ASK_FOR: ReadonlyArray<{ mark: string; label: string }> = [
  { mark: 'matchRatePct', label: '401(k) match' },
  { mark: 'bonusPct', label: 'Bonus target' },
  { mark: 'rsuAnnual', label: 'Equity value' },
  { mark: 'hsaMonthly', label: 'Employer HSA' },
  { mark: 'healthcarePremium', label: 'Healthcare premium' },
  { mark: 'ptoDays', label: 'PTO days' },
]

/**
 * The analytics field names are snake_case and the provenance keys are
 * camelCase, so a correction signal keyed on one cannot find the other.
 *
 * Written out rather than derived by transforming the string, because two of
 * them do not correspond at all — `state` against `jobState`, and
 * `espp_discount_pct` against `esppDiscount`. A snake-to-camel helper would
 * have looked right and silently missed both, which is the sort of bug that
 * shows up as a metric quietly reading zero.
 */
const ANALYTICS_TO_MARK: Record<string, string> = {
  salary: 'salary',
  state: 'jobState',
  bonus_pct: 'bonusPct',
  match_rate_pct: 'matchRatePct',
  match_up_to_pct: 'matchUpToPct',
  hsa_monthly: 'hsaMonthly',
  healthcare_premium: 'healthcarePremium',
  rsu_annual: 'rsuAnnual',
  pto_days: 'ptoDays',
  espp_discount_pct: 'esppDiscount',
  // No document carries these; listed so a typed value is recorded as entered (see `typed`).
  signing_bonus: 'signingBonus',
  espp_contrib_pct: 'esppContrib',
  rent_monthly: 'rentMonthly',
  city: 'city',
}

/**
 * The example terms the form opens with. Shown in the fields (greyed, "example") and named in the one
 * conditional line under a take-home result; never in a figure that reads as a fact about this offer.
 */
const EXAMPLE_BONUS_PCT = 10;
const EXAMPLE_MATCH_RATE_PCT = 100;
const EXAMPLE_MATCH_UP_TO_PCT = 6;

/** "base", "base and match", "base, bonus and match". */
function listParts(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

// ── Main component ─────────────────────────────────────────────────────────────

export interface OfferAnalysisToolProps {
  /**
   * Paid-traffic layout: the ad's result is the first screen, with the salary
   * field inside it. See components/OfferCampaignHero.tsx. Everything below
   * the first screen is identical — same sections, same math, same results.
   */
  campaign?: boolean
  /**
   * The `page` property on the tool's own events (share card, feedback). The canonical page keeps the
   * default; a landing that hosts the tool passes its own path, so a breakdown by `page` does not merge them.
   */
  page?: string
}

export function OfferAnalysisTool({ campaign = false, page = '/offer' }: OfferAnalysisToolProps = {}) {
  // 1. Base salary
  /**
   * Campaign traffic opens on the figure from the creative, so the promise in
   * the ad is already on screen and the first action is correcting it rather
   * than producing it. Organic traffic starts empty, as it should: nobody
   * arriving from search has been told a number.
   */
  const [salaryInput, setSalaryInput] = useState(campaign ? EXAMPLE.salary.toLocaleString() : '');
  const [salary, setSalary] = useState(campaign ? EXAMPLE.salary : 0);
  const [jobState, setJobState] = useState('');
  const [taxResult, setTaxResult] = useState<TaxResult | null>(null);
  const [taxLoading, setTaxLoading] = useState(false);

  // 2. Bonus
  const [bonusPct, setBonusPct] = useState(EXAMPLE_BONUS_PCT);

  // 3. 401k match
  const [matchRatePct, setMatchRatePct] = useState(EXAMPLE_MATCH_RATE_PCT);
  const [matchUpToPct, setMatchUpToPct] = useState(EXAMPLE_MATCH_UP_TO_PCT);

  // 4. Health & benefits
  const [hsaMonthly, setHsaMonthly] = useState(0);
  const [healthcarePremium, setHealthcarePremium] = useState(0);

  // 5. Equity
  /**
   * Campaign traffic inherits the ad's equity along with its salary.
   *
   * The creative's offer has $6,580 of vesting in it, and that is what carries
   * $62,000 to the $78,500 it promises. Displaying it in the hero without the
   * tool actually holding it produced two totals on one page: $78,500 at the
   * top and $71,920 in the result card below, which is the same
   * message-to-page break the hero exists to close. It is a pre-filled line
   * like the bonus and the match, visible in the breakdown and editable in
   * section five.
   */
  const [rsuAnnual, setRsuAnnual] = useState(campaign ? EXAMPLE.equity : 0);
  const [signingBonus, setSigningBonus] = useState(0);

  /**
   * The hero's two controls.
   *
   * The button does not compute — the tool already recomputes on every
   * keystroke, so by the time it is pressed the answer exists further down the
   * page. What it does is carry the visitor to it, which from their side is
   * the same thing and is the whole promise of the label. With no salary yet
   * there is nothing to show, so it puts the cursor in the field instead of
   * scrolling to an empty screen.
   */
  const salaryRef = useRef<HTMLInputElement>(null);

  /**
   * Aim, then re-aim.
   *
   * A single scrollIntoView lands short here, and badly. The first salary
   * renders six more sections beneath the button, and the tax call adds rows
   * to them as it resolves — measured at roughly 1,800px of growth arriving
   * after the scroll had already started, which left the answer a screen and a
   * half below where the browser stopped. Re-running it as the layout settles
   * costs nothing when the page is already still.
   */
  const scrollToAnswer = useCallback(() => {
    const go = () =>
      document.getElementById('offer-answer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    go();
    const timers = [600, 1400, 2400].map((ms) => setTimeout(go, ms));
    return () => timers.forEach(clearTimeout);
  }, []);

  /**
   * B4: the empty-salary path is what most first taps are.
   *
   * Focusing the field says "something happened here" and nothing about what
   * to put in it — on a page whose own copy is about seven numbers, "which
   * one?" is a fair question. The hint names the one that needs nothing
   * looked up, and clears itself the moment a figure arrives.
   */
  const [showSalaryHint, setShowSalaryHint] = useState(false);

  const revealAnswer = useCallback(() => {
    if (salary <= 0) {
      salaryRef.current?.focus();
      setShowSalaryHint(true);
      track('offer_quickstart_cta', { tool: 'offer', outcome: 'no_salary' });
      return;
    }
    setShowSalaryHint(false);
    track('offer_quickstart_cta', { tool: 'offer', outcome: 'scrolled_to_answer' });
    scrollToAnswer();
  }, [salary, scrollToAnswer]);

  /**
   * The upload card renders only once asked for. Sitting open under the salary card it was a second decision
   * before the first one was made — two buttons and three paragraphs about a document most search visitors do
   * not have to hand (first-paycheck's upload-first screen engaged 1 in 28). The one-line link stays.
   */
  const [uploadOpen, setUploadOpen] = useState(false);
  const scrollToUploadRef = useRef(false);
  const jumpToUpload = useCallback(() => {
    track('offer_quickstart_upload_link', { tool: 'offer' });
    track('offer_upload_opened', { tool: 'offer', via: campaign ? 'campaign_hero' : 'link' });
    scrollToUploadRef.current = true;
    setUploadOpen(true);
  }, [campaign]);
  useEffect(() => {
    if (!uploadOpen || !scrollToUploadRef.current) return;
    scrollToUploadRef.current = false;
    document.getElementById('offer-upload')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  const [showEspp, setShowEspp] = useState(false);
  const [esppContrib, setEsppContrib] = useState(10);
  const [esppDiscount, setEsppDiscount] = useState(15);

  // 6. PTO
  const [ptoDays, setPtoDays] = useState(15);

  // 7. Housing
  const [city, setCity] = useState('');
  const [rentMonthly, setRentMonthly] = useState(0);

  // 50/30/20
  const [needsPct, setNeedsPct] = useState(50);
  const [wantsPct, setWantsPct] = useState(30);
  const savingsPct = Math.max(0, 100 - needsPct - wantsPct);

  /**
   * Which inputs came off an uploaded letter rather than from the user.
   *
   * Only used to mark them. The values themselves live in the same state as
   * every typed value, so there is no second source of truth to keep in sync,
   * and editing a prefilled field is not a special case — it is just typing.
   */
  const [fromLetter, setFromLetter] = useState<Record<string, { quote: string; doc: DocLabel }>>({});
  const [offerUploaded, setOfferUploaded] = useState(false);
  const [benefitsUploaded, setBenefitsUploaded] = useState(false);
  const letterUploaded = offerUploaded || benefitsUploaded;

  /**
   * "Not in your letter" is only true if a letter was read.
   *
   * Tracking one flag for both documents put that badge on the salary field of
   * someone who had uploaded a benefits guide and no letter — asserting that a
   * document they never supplied failed to mention their salary. A field is
   * only reported missing from a document that could plausibly have contained
   * it, and is named after the one actually read.
   */
  const SHARED_WITH_BENEFITS = new Set(['matchRatePct', 'matchUpToPct', 'hsaMonthly', 'healthcarePremium']);
  const sourceOf = (key: string) => {
    const shared = SHARED_WITH_BENEFITS.has(key);
    const uploaded = shared ? offerUploaded || benefitsUploaded : offerUploaded;
    // Name every document that was read and could have held this field. With
    // both uploaded, "not in your letter" is true but understates it — the
    // guide did not have it either, and that is the more useful fact.
    const doc: 'letter' | 'benefits guide' | 'documents' = !shared
      ? 'letter'
      : offerUploaded && benefitsUploaded
        ? 'documents'
        : benefitsUploaded
          ? 'benefits guide'
          : 'letter';
    return { uploaded, doc };
  };

  /**
   * Which inputs the user, or a letter, has actually spoken for.
   *
   * This form ships with a filled-in 401(k) match, bonus target and PTO figure
   * so the package number means something before anyone types. They are
   * examples — but a solid black 100 in a box is indistinguishable from a 100
   * somebody entered, so the form asserts its own guesses in the same voice it
   * uses for the salary you typed. Untouched values render in the same grey as
   * a placeholder, which is the idiom already used for the empty ones.
   *
   * A value read off a letter counts as spoken for: it is a real figure about
   * this offer, so it renders solid alongside anything typed.
   */
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  /**
   * Every field the visitor has typed into, by input key — the complement of `fromLetter` for deciding what
   * counts as entered (see enteredOfferInputs). `touched` above covers only the fields that open with an
   * example; this covers all of them, recorded in the one handler every field reports through.
   */
  const [typed, setTyped] = useState<Record<string, true>>({});
  /**
   * Which view the bonus and match sections show. Unset, it follows the answer: the question until the term is
   * entered (typed, confirmed, or read off a letter), then a one-line summary. "Change" reopens the question and
   * "Different" opens the controls.
   */
  const [termView, setTermView] = useState<Record<'bonus' | 'match', 'ask' | 'edit' | null>>({ bonus: null, match: null });
  const showTerm = (term: 'bonus' | 'match', view: 'ask' | 'edit' | null) => setTermView((prev) => ({ ...prev, [term]: view }));
  const touch = (key: string) =>
    setTouched((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  const example = (key: string) =>
    touched[key] || fromLetter[key] ? '' : 'text-gray-500';
  const missingAsks = ASK_FOR.filter((a) => !fromLetter[a.mark]);

  const engagedRef = useRef(false);
  /**
   * Counts engagement so the feedback prompt can wait for a few of them, and so
   * tool_completed knows whether anything on screen came from the visitor.
   *
   * State rather than a ref because both of those depend on re-rendering. It
   * only ever increments, so the extra renders are bounded by how much someone
   * does.
   */
  const [fieldChangeCount, setFieldChangeCount] = useState(0);

  /**
   * One place that says "the visitor did something".
   *
   * Declared above applyParsed because an upload has to reach it too. A parse
   * that populates six fields is the highest-intent action on this page, and
   * counting it as zero engagement would have reported the people who used the
   * feature it was built around as bounces.
   */
  /**
   * What produced the completion: a typed field, or a parsed document.
   *
   * Recorded from the FIRST engagement rather than the last, because the
   * question it answers is which route into the tool works — somebody who
   * uploads and then tweaks a number was brought here by the upload.
   */
  const [firstTrigger, setFirstTrigger] = useState<'field_change' | 'upload' | null>(null);

  /**
   * Which fields the visitor touched, and when the page was first seen.
   *
   * `fieldChangeCount` alone cannot answer "has this person given us enough to
   * produce a real answer" — five edits to the same slider is five. The set
   * can, and it is also what `fields_filled` reports.
   */
  const touchedFieldsRef = useRef<Set<string>>(new Set());
  const viewedAtRef = useRef<number>(Date.now());

  const markEngaged = useCallback((source: string) => {
    touchedFieldsRef.current.add(source);
    if (!engagedRef.current) {
      engagedRef.current = true;
      setFirstTrigger(source.startsWith('upload') ? 'upload' : 'field_change');
      track('tool_engaged', { tool: 'offer', first_field: source });
    }
    setFieldChangeCount((n) => n + 1);
  }, []);

  const applyParsed = useCallback((parsed: ParsedOffer, kind: DocKind) => {
    // Provenance is per field, not per session. A visitor who uploads both
    // documents has some values from each, and a badge that says "letter" over
    // a figure read from the benefits guide is exactly the mislabelling this
    // whole mechanism exists to prevent.
    const from: DocLabel = kind === 'benefits' ? 'benefits guide' : 'letter';
    const marks: Record<string, { quote: string; doc: DocLabel }> = {};

    if (parsed.baseSalaryAnnual) {
      const v = Math.round(parsed.baseSalaryAnnual.value);
      setSalaryInput(v.toLocaleString());
      setSalary(v);
      marks.salary = { quote: parsed.baseSalaryAnnual.quote, doc: from };
    }
    if (parsed.workStateCode) {
      setJobState(parsed.workStateCode.value);
      marks.jobState = { quote: parsed.workStateCode.quote, doc: from };
    }
    if (parsed.targetBonusPct) {
      setBonusPct(parsed.targetBonusPct.value);
      marks.bonusPct = { quote: parsed.targetBonusPct.quote, doc: from };
    }
    if (parsed.matchRatePct) {
      setMatchRatePct(parsed.matchRatePct.value);
      marks.matchRatePct = { quote: parsed.matchRatePct.quote, doc: from };
    }
    if (parsed.matchUpToPct) {
      setMatchUpToPct(parsed.matchUpToPct.value);
      marks.matchUpToPct = { quote: parsed.matchUpToPct.quote, doc: from };
    }
    if (parsed.employerHsaAnnual) {
      setHsaMonthly(Math.round(parsed.employerHsaAnnual.value / 12));
      marks.hsaMonthly = { quote: parsed.employerHsaAnnual.quote, doc: from };
    }
    if (parsed.healthcarePremiumMonthly) {
      setHealthcarePremium(Math.round(parsed.healthcarePremiumMonthly.value));
      marks.healthcarePremium = { quote: parsed.healthcarePremiumMonthly.quote, doc: from };
    }
    if (parsed.equityAnnualUsd) {
      setRsuAnnual(Math.round(parsed.equityAnnualUsd.value));
      marks.rsuAnnual = { quote: parsed.equityAnnualUsd.quote, doc: from };
    }
    if (parsed.ptoDays) {
      setPtoDays(parsed.ptoDays.value);
      marks.ptoDays = { quote: parsed.ptoDays.quote, doc: from };
    }
    if (parsed.esppDiscountPct) {
      setEsppDiscount(parsed.esppDiscountPct.value);
      // The ESPP section is collapsed by default. A letter that names a
      // discount is a letter with an ESPP, so open it — a value the user
      // cannot see is a value we did not really give them.
      setShowEspp(true);
      marks.esppDiscount = { quote: parsed.esppDiscountPct.quote, doc: from };
    }

    /**
     * Nothing the letter did not state may put a dollar into the package.
     *
     * This form ships with assumptions for the terms people cannot recall —
     * a 100% match up to 6%, a 10% bonus target. They are reasonable defaults
     * for someone filling the form in by hand, and they become a false claim
     * the moment a letter is uploaded: on a real $295,000 offer that never
     * mentions a 401(k), the untouched default quietly adds $17,700 of
     * employer match to a total presented as "from your letter".
     *
     * So the money-bearing assumptions are cleared. PTO is left at 15 because
     * that is the market baseline this tool measures against rather than a
     * claim about this offer — at 15 it contributes exactly zero, which is the
     * same test every other field here has to pass. It is still labelled.
     *
     * The user can put any of them back. The difference is that doing so is
     * now their statement rather than ours.
     */
    /**
     * Only an offer letter clears the assumptions, and the distinction is not
     * a detail. An offer letter is a complete statement of the offer, so a
     * term it omits is a term the reader has to supply — and leaving our
     * default in its place turns a guess into an implied quotation.
     *
     * A benefits guide is not that. It is silent on salary, bonus and PTO by
     * design, and reading it says nothing whatever about them. Clearing them
     * here would delete numbers the user had typed or a letter had supplied,
     * on the strength of a document that was never asked about them.
     */
    if (kind === 'offer') {
      if (!marks.bonusPct) setBonusPct(0);
      if (!marks.matchRatePct) setMatchRatePct(0);
      if (!marks.matchUpToPct) setMatchUpToPct(0);
    }

    // Merged, not replaced: a benefits guide read after an offer letter adds
    // the match and the HSA to what the letter already gave.
    setFromLetter((prev) => ({ ...prev, ...marks }));
    if (kind === 'benefits') setBenefitsUploaded(true);
    else setOfferUploaded(true);

    // A parse that filled nothing is not engagement — doc_parse_failed already
    // covers that case, and counting it would credit the tool for a document
    // it could not read.
    if (Object.keys(marks).length > 0) {
      markEngaged(kind === 'benefits' ? 'upload_benefits_guide' : 'upload_offer_letter');
    }
  }, [markEngaged]);


  // Metro/city options
  const [metroOptions, setMetroOptions] = useState<Array<{ label: string; value: string }>>([]);
  const [loadingMetros, setLoadingMetros] = useState(false);

  // Market rent data
  const [marketRentData, setMarketRentData] = useState<{
    medianRent: number;
    marketLow: number;
    marketHigh: number;
    tier: string;
  } | null>(null);
  const [loadingMarketRent, setLoadingMarketRent] = useState(false);
  const [marketRentComparison, setMarketRentComparison] = useState<'above' | 'overlap' | 'below' | null>(null);

  // ── Load metro options when state changes ───────────────────────────────────
  useEffect(() => {
    if (!jobState) {
      setMetroOptions([]);
      setCity('');
      return;
    }

    setLoadingMetros(true);
    const url = `/api/zori?state=${jobState}`;
    fetch(url)
      .then(res => {
        if (!res.ok) throw new Error(`API error: ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (data.options && Array.isArray(data.options)) {
          setMetroOptions(data.options);
        } else {
          setMetroOptions([]);
        }
      })
      .catch(err => {
        console.error('Failed to load metro options:', err);
        setMetroOptions([]);
      })
      .finally(() => {
        setLoadingMetros(false);
      });
  }, [jobState]);

  // ── Tax API call ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (salary <= 0) { setTaxResult(null); return; }
    /**
     * No state, no call.
     *
     * This used to send `jobState || 'CA'`, so anybody who had not picked a
     * state was quietly given California's schedule and shown the result as
     * their take-home. In campaign mode there IS no state selector on the
     * first screen, which made California the default for every visitor
     * arriving from an ad. At $70,000 that is $1,811 of state tax charged to
     * someone in Texas who owes none.
     *
     * Leaving taxResult null falls through to the local estimate, which is the
     * honest answer to "I have not said where I work" and is labelled
     * approximate on screen. The same rule useTaxEstimate already follows.
     */
    if (!jobState) { setTaxResult(null); return; }
    let cancelled = false;
    setTaxLoading(true);
    fetch('/api/tax', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ salaryAnnual: salary, state: jobState }),
    })
      .then(r => r.json())
      .then((data: TaxResult) => { if (!cancelled) { setTaxResult(data); setTaxLoading(false); } })
      .catch(() => { if (!cancelled) setTaxLoading(false); });
    return () => { cancelled = true; };
  }, [salary, jobState]);

  // ── Calculations ─────────────────────────────────────────────────────────────
  /**
   * The fourteen fields the value of an offer actually depends on, gathered out
   * of the component's own state.
   *
   * They stay as separate useState scalars up here because every one of them is
   * bound to its own input, and collapsing them into an object would mean a new
   * handler for each. The object exists only at the boundary, which is also the
   * shape a second offer will arrive in.
   */
  const offerInputs = useMemo<OfferInputs>(() => ({
    salary, bonusPct, matchRatePct, matchUpToPct, hsaMonthly, healthcarePremium,
    rsuAnnual, signingBonus, showEspp, esppContrib, esppDiscount, ptoDays, rentMonthly, savingsPct,
  }), [
    salary, bonusPct, matchRatePct, matchUpToPct, hsaMonthly, healthcarePremium,
    rsuAnnual, signingBonus, showEspp, esppContrib, esppDiscount, ptoDays, rentMonthly, savingsPct,
  ]);

  /**
   * The tax figure, plus the city income tax /api/tax cannot price.
   *
   * This tool asks for a city and works a rent line off take-home, which is
   * the rent tool's calculation — so without this the two pages told the same
   * person in New York two different take-home numbers, $190 a month apart.
   * Folded into stateTaxAnnual as well as the net so that effectiveTaxRate,
   * which prices bonus and equity, sees it too.
   */
  const taxWithLocal = useMemo(() => {
    if (!taxResult) return null;
    const local = localTaxAnnual(city, Math.max(0, salary - STANDARD_DEDUCTION_2026_SINGLE));
    if (local <= 0) return taxResult;
    return {
      ...taxResult,
      stateTaxAnnual: taxResult.stateTaxAnnual + local,
      netIncomeAnnual: Math.max(0, taxResult.netIncomeAnnual - local),
    };
  }, [taxResult, city, salary]);

  const calc = useMemo(() => computeOfferValue(offerInputs, taxWithLocal), [offerInputs, taxWithLocal]);

  /**
   * What the visitor has actually told us, and the offer priced on that alone.
   *
   * `calc` keeps the example terms so the fields above can show what they are worth; everything that reads as a
   * statement about this offer — the headline, the package card, the asks, the comparison, the app handoff and
   * the text — reads `shown`. The one exception is the ad's own example on a campaign landing, shown as an
   * example until a salary is typed.
   */
  const entered = useMemo(() => {
    const s = new Set<string>([...Object.keys(typed), ...Object.keys(fromLetter)]);
    if (salary > 0) s.add('salary');
    if (jobState) s.add('jobState');
    return s;
  }, [typed, fromLetter, salary, jobState]);
  const enteredInputs = useMemo(() => enteredOfferInputs(offerInputs, entered), [offerInputs, entered]);
  const calcEntered = useMemo(() => computeOfferValue(enteredInputs, taxWithLocal), [enteredInputs, taxWithLocal]);
  const campaignDemo = campaign && !typed.salary && !fromLetter.salary;
  const shownInputs = campaignDemo ? offerInputs : enteredInputs;
  const shown = campaignDemo ? calc : calcEntered;

  /**
   * The sentence the hidden status region reads out. Written 500ms after the
   * inputs settle, so a screen reader hears the result once per change rather
   * than on every drag frame of a slider, which is what aria-live on the
   * visible total would do. Never for a campaign landing's example: those
   * figures are not the visitor's.
   */
  const [announcement, setAnnouncement] = useState('');
  const announceTotal = campaignDemo || !shown ? null : shown.totalPackage;
  const announceTakeHome = campaignDemo || !shown ? null : shown.takeHomeMonthly;
  useEffect(() => {
    if (announceTotal === null || announceTakeHome === null) return;
    const t = setTimeout(() => setAnnouncement(
      `Total package ${fc(announceTotal)}. Estimated take-home ${fc(announceTakeHome)} a month.`,
    ), 500);
    return () => clearTimeout(t);
  }, [announceTotal, announceTakeHome]);

  /**
   * Hand the figures the result card shows to the "7 numbers in your offer"
   * chips below the tool (components/OfferNumberChips), so hovering Equity
   * shows this visitor's equity, not just what equity means. Never on a
   * campaign landing's example, and cleared on unmount.
   */
  useEffect(() => {
    if (!shown || campaignDemo) {
      publishOfferFigures(null);
      return;
    }
    publishOfferFigures({
      salary: shownInputs.salary,
      takeHomeMonthly: shown.takeHomeMonthly,
      bonusPct: shownInputs.bonusPct,
      annualBonus: shown.annualBonus,
      bonusEntered: entered.has('bonusPct'),
      matchRatePct: shownInputs.matchRatePct,
      matchUpToPct: shownInputs.matchUpToPct,
      annual401kMatch: shown.annual401kMatch,
      matchEntered: entered.has('matchRatePct') || entered.has('matchUpToPct'),
      annualHsa: shown.annualHsa,
      annualHealthcare: shown.annualHealthcare,
      benefitsEntered: entered.has('hsaMonthly') || entered.has('healthcarePremium'),
      rsuAnnual: shownInputs.rsuAnnual,
      annualEspp: shown.annualEspp,
      equityEntered: entered.has('rsuAnnual') || shown.annualEspp > 0,
      ptoDays: shownInputs.ptoDays,
      ptoValue: shown.ptoValue,
      ptoEntered: entered.has('ptoDays'),
      rentMonthly: shownInputs.rentMonthly,
      rentPct: shown.rentPct,
    });
  }, [shown, shownInputs, entered, campaignDemo]);
  useEffect(() => () => publishOfferFigures(null), []);
  const packageParts = useMemo(
    () => (calcEntered ? enteredPackageParts(calcEntered, enteredInputs) : []),
    [calcEntered, enteredInputs],
  );
  /** Which result the headline states: take-home on the salary alone, the package once part of it is entered. */
  const headline: 'example' | 'package' | 'take_home' = campaignDemo ? 'example' : packageParts.length > 0 ? 'package' : 'take_home';
  /** The worked example for the conditional line, on this salary. Only while neither bonus nor match is entered. */
  const exampleTotal = useMemo(() => {
    if (entered.has('bonusPct') || entered.has('matchRatePct') || entered.has('matchUpToPct')) return null;
    return computeOfferValue(
      { ...enteredInputs, bonusPct: EXAMPLE_BONUS_PCT, matchRatePct: EXAMPLE_MATCH_RATE_PCT, matchUpToPct: EXAMPLE_MATCH_UP_TO_PCT },
      taxWithLocal,
    )?.totalPackage ?? null;
  }, [entered, enteredInputs, taxWithLocal]);
  const levers = useMemo(() => computeLevers(shownInputs, taxWithLocal), [shownInputs, taxWithLocal]);
  /** The one place the example terms are named next to a result: conditional, and with the assumptions said. */
  const exampleLine =
    exampleTotal !== null && exampleTotal > salary ? (
      <>
        If the letter also has a bonus or a 401(k) match, the package is bigger: for example, a {EXAMPLE_BONUS_PCT}%
        bonus and a {EXAMPLE_MATCH_RATE_PCT}% match on the first {EXAMPLE_MATCH_UP_TO_PCT}% of salary would put it
        near {fc(exampleTotal)}. Answer the bonus and match questions below to see yours.
      </>
    ) : null;

  // ── The second offer ─────────────────────────────────────────────────────────
  /**
   * One piece of state, not fourteen more.
   *
   * The first offer's fields stay as separate scalars because each is bound to
   * its own input. A second set of those would double a form that is already
   * the longest on the site, so the comparison table is the input for this one:
   * every cell in its column is editable, and an uploaded second letter fills
   * them in.
   */
  const [offerB, setOfferB] = useState<OfferInputs | null>(null);
  const [bState, setBState] = useState('');
  const [bCity, setBCity] = useState('');
  const [bTax, setBTax] = useState<TaxResult | null>(null);
  const [bTaxLoading, setBTaxLoading] = useState(false);
  const [bMetros, setBMetros] = useState<Array<{ label: string; value: string }>>([]);
  const [bLoadingMetros, setBLoadingMetros] = useState(false);

  const startCompare = useCallback(() => {
    // Seeded from the first offer, because the fields most likely to be equal
    // are the ones nobody wants to retype: match terms, HSA, premium, leave.
    // Salary and location start empty — those are the reason there are two.
    // Entered terms only: A's example bonus and match are not facts about A, let alone about B. The bonus is
    // never carried: it is set per offer, and the note under the form names only what was carried.
    setOfferB({ ...enteredInputs, salary: 0, bonusPct: 0, rentMonthly: 0, rsuAnnual: 0, signingBonus: 0 });
    track('offer_compare_started', { tool: 'offer' });
  }, [enteredInputs]);

  const clearCompare = useCallback(() => {
    setOfferB(null);
    setBState('');
    setBCity('');
    setBTax(null);
  }, []);

  const patchB = useCallback((patch: Partial<OfferInputs>) => {
    setOfferB(prev => (prev ? { ...prev, ...patch } : prev));
  }, []);

  // Tax for the second offer, in its own state. Two calls rather than one is
  // the price of the whole feature: "take-home in each offer's own state" is
  // meaningless if both are taxed in the first offer's.
  useEffect(() => {
    if (!offerB || offerB.salary <= 0) { setBTax(null); return; }
    let cancelled = false;
    setBTaxLoading(true);
    fetch('/api/tax', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ salaryAnnual: offerB.salary, state: bState || jobState || 'CA' }),
    })
      .then(r => r.json())
      .then((data: TaxResult) => { if (!cancelled) { setBTax(data); setBTaxLoading(false); } })
      .catch(() => { if (!cancelled) setBTaxLoading(false); });
    return () => { cancelled = true; };
  }, [offerB, bState, jobState]);

  useEffect(() => {
    if (!bState) { setBMetros([]); return; }
    let cancelled = false;
    setBLoadingMetros(true);
    fetch(`/api/zori?state=${bState}`)
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then(data => { if (!cancelled) setBMetros(Array.isArray(data.options) ? data.options : []); })
      .catch(() => { if (!cancelled) setBMetros([]); })
      .finally(() => { if (!cancelled) setBLoadingMetros(false); });
    return () => { cancelled = true; };
  }, [bState]);

  // Market rent for the second city, so the rent line is filled rather than
  // asked for. Only when it is still empty — a typed figure is the real one.
  useEffect(() => {
    if (!bCity || !bState) return;
    let cancelled = false;
    fetch(`/api/zori?state=${bState}&region=${encodeURIComponent(bCity)}`)
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then(data => {
        if (cancelled || !data.medianRent) return;
        setOfferB(prev => (prev && prev.rentMonthly === 0
          ? { ...prev, rentMonthly: Math.round(data.medianRent) }
          : prev));
      })
      .catch(() => { /* the field stays empty and asks for itself */ });
    return () => { cancelled = true; };
  }, [bCity, bState]);

  const calcB = useMemo(() => (offerB ? computeOfferValue(offerB, bTax) : null), [offerB, bTax]);

  // The two offers as the comparison and its table read them: entered terms only (see `shown`).
  const sideA = useMemo<OfferSide | null>(
    () => (shown ? { label: 'Offer A', location: city ? `${city}, ${jobState}` : '', inputs: shownInputs, value: shown } : null),
    [shown, city, jobState, shownInputs],
  );
  // calcB is null until the second offer has a salary, and the place you
  // type that salary is inside this table — so it renders empty rather than
  // not at all.
  const sideB = useMemo<OfferSide | null>(
    () => (offerB ? { label: 'Offer B', location: bCity ? `${bCity}, ${bState}` : '', inputs: offerB, value: calcB ?? EMPTY_OFFER_VALUE } : null),
    [offerB, calcB, bCity, bState],
  );
  const comparison = useMemo(() => (sideA && sideB ? compareOffers(sideA, sideB) : null), [sideA, sideB]);



  // ── Market rent data load ────────────────────────────────────────────────────
  useEffect(() => {
    if (!city || !jobState) {
      setMarketRentData(null);
      setMarketRentComparison(null);
      return;
    }

    setLoadingMarketRent(true);
    const url = `/api/zori?state=${jobState}&region=${encodeURIComponent(city)}`;
    fetch(url)
      .then(res => {
        if (!res.ok) throw new Error(`API error: ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (data.medianRent) {
          const marketRange = calculateMarketRentRange(data.medianRent);

          // Auto-fill rent with median if not already set
          if (rentMonthly === 0) {
            setRentMonthly(Math.round(data.medianRent));
          }

          setMarketRentData({
            medianRent: data.medianRent,
            marketLow: marketRange.marketLow,
            marketHigh: marketRange.marketHigh,
            tier: marketRange.tier,
          });

          // Calculate comparison based on safe range
          if (calc) {
            const safeLow = Math.round(calc.takeHomeMonthly * 0.28);
            const safeHigh = Math.round(calc.takeHomeMonthly * 0.35);
            const comparison = compareMarketToSafe(
              marketRange.marketLow,
              marketRange.marketHigh,
              safeLow,
              safeHigh
            );
            setMarketRentComparison(comparison);
          }
        }
      })
      .catch(err => {
        console.error('Failed to load market rent data:', err);
        setMarketRentData(null);
      })
      .finally(() => {
        setLoadingMarketRent(false);
      });
  }, [city, jobState, calc, rentMonthly]);

  // ── Analytics helpers ───────────────────────────────────────────────────────

  /**
   * Second step of the funnel: tool_viewed -> tool_engaged -> tool_completed ->
   * tool_cta_clicked -> cta_click_signup.
   *
   * `offer_tool_field_changed` fires on every keystroke, which measures effort
   * but cannot be a funnel step — a funnel needs one event per person per step.
   * This fires once, on the first field anyone touches.
   */
  /**
   * Every edit already flows through trackFieldChange, so the correction signal
   * hangs off it rather than being wired into a dozen onChange handlers where
   * one would inevitably be missed.
   *
   * `fromLetterRef` mirrors the state because this callback is created once —
   * reading `fromLetter` directly would close over the empty object it held on
   * mount, and the check would never fire.
   */
  const fromLetterRef = useRef<Record<string, { quote: string; doc: DocLabel }>>({});
  /** Which document-sourced fields the user has corrected, for doc_confirmed. */
  const editedFromDocRef = useRef<Set<string>>(new Set());
  useEffect(() => { fromLetterRef.current = fromLetter; }, [fromLetter]);

  const trackFieldChange = useCallback((field: string, value: any) => {
    const markKey = ANALYTICS_TO_MARK[field] ?? '';
    const source = fromLetterRef.current[markKey];
    if (source) {
      editedFromDocRef.current.add(markKey);
      trackDocFieldEdited({
        fieldKey: field,
        docClass: source.doc === 'benefits guide' ? 'benefits_guide' : 'offer_letter',
        tool: 'offer',
      });
    }
    if (markKey) setTyped((prev) => (prev[markKey] ? prev : { ...prev, [markKey]: true }));
    markEngaged(field);
    track('offer_tool_field_changed', {
      field,
      value_type: typeof value === 'number' ? 'number' : 'string',
      has_value: !!value,
    });
  }, [markEngaged]);

  /**
   * This tool recomputes live with no submit button, so there is no single
   * instant a result "lands" to hang the prompt on. Five edits is the stand-in:
   * enough that the running total has moved under them a few times and the
   * number on screen is theirs rather than a default.
   */
  const feedbackRevealed = useCountReveal(fieldChangeCount, {
    threshold: 5,
    enabled: !!calc,
  });

  /**
   * What a share of this result asserts.
   *
   * The uplift percentage, never the package. This tool has always followed
   * that rule — salary is the one number an offer post cannot contain — but
   * the claim existed only inside a PNG, so a share was a dead end. It is a
   * link now, which renders its own preview card and can be clicked.
   *
   * Relative on the server so a preview deploy does not point its shares at
   * production.
   */
  /**
   * Once there are two offers, the shareable finding is the comparison, not the
   * uplift. "One offer paid 24% more and left me 15% less every month" is the
   * only genuinely surprising sentence this tool produces; "my package is 16%
   * above base" is true of nearly every offer.
   */
  const shareClaim = comparison
    ? buildOfferCompareClaim({
        totalA: comparison.totals.a,
        totalB: comparison.totals.b,
        leftA: comparison.leftAfterRent.a,
        leftB: comparison.leftAfterRent.b,
      })
    : buildOfferClaim({
        totalPackage: calc?.totalPackage ?? 0,
        base: salary,
      });

  const shareCompare =
    shareClaim.kind === 'compare_split' || shareClaim.kind === 'compare_agree'
      ? {
          pkgPct: shareClaim.pkgPct,
          monthPct: shareClaim.monthPct,
          split: shareClaim.kind === 'compare_split',
        }
      : null;
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/s/offer/${encodeOfferClaim(shareClaim)}`
      : `/s/offer/${encodeOfferClaim(shareClaim)}`;
  const shareText = offerClaimHeadline(shareClaim);


  const trackEsppToggle = useCallback((isOpen: boolean) => {
    track('offer_tool_espp_toggled', { espp_expanded: isOpen });
  }, []);

  // ── CTA ──────────────────────────────────────────────────────────────────────
  const handleSignUp = useCallback((placement: 'button' | 'preview_tile' | 'hero' = 'button') => {
    if (!salary) return;
    // Phase 0 funnel event (mirrors the rent tool with tool: 'offer').
    // `placement` distinguishes the primary button from the clickable preview
    // tile — without it both targets fire an identical event and we can't tell
    // which one is doing the work.
    /**
     * The confirm point, and it has to be here rather than at analysis-complete.
     *
     * This tool computes live, so the answer resolves the instant an upload
     * lands — before the user has had any chance to correct anything. Firing
     * there made `fields_edited` structurally zero: the ordering in a real
     * session was doc_parsed, doc_confirmed, then doc_field_edited, which is
     * the wrong way round for a metric meant to say how much of the extraction
     * survived review. Leaving for the app is a decision taken AFTER the
     * corrections, so it is the moment worth counting.
     */
    const marks = fromLetterRef.current;
    if (Object.keys(marks).length > 0) {
      trackDocConfirmed({
        docClasses: [
          ...new Set(
            Object.values(marks).map((m): DocClass =>
              m.doc === 'benefits guide' ? 'benefits_guide' : 'offer_letter'
            )
          ),
        ],
        fieldsFromDoc: Object.keys(marks).length,
        fieldsEdited: editedFromDocRef.current.size,
        tool: 'offer',
      });
    }

    /**
     * Params built once, so the event's `destination` and the navigation
     * cannot drift apart. appLink() owns the cross-domain attribution: last-
     * touch UTMs, first touch where it differs, the ad click IDs, and the
     * PostHog distinct_id as ph_did so weleap.app can identify() the same
     * person rather than counting them twice.
     */
    const destination = appLink('/react/#analyze', {
      src: 'offer_tool',
      salary: String(salary),
      state: jobState,
      // Entered terms only. The app prefills onboarding from these and marks them as from the offer, so an
      // example value sent here would come back to the visitor as something their letter said.
      bonus: shownInputs.bonusPct ? String(shownInputs.bonusPct) : '',
      matchRate: shownInputs.matchRatePct ? String(shownInputs.matchRatePct) : '',
      matchUpTo: shownInputs.matchUpToPct ? String(shownInputs.matchUpToPct) : '',
      hsa: shownInputs.hsaMonthly ? String(shownInputs.hsaMonthly) : '',
      rsu: shownInputs.rsuAnnual ? String(shownInputs.rsuAnnual) : '',
      city,
      rent: rentMonthly ? String(rentMonthly) : '',
    });

    /**
     * `cta` and `destination` added Oct 18 so a handoff can be told apart by
     * which button produced it and where it went. `placement` stays — saved
     * insights read it.
     *
     * Delivery is deliberately unchanged. The spec that asked for these also
     * asked for a 150ms deferred navigation "so the event is not lost to the
     * page unload": posthog-js already uses sendBeacon, both events were
     * confirmed arriving after navigation on production, and delaying a tap
     * before navigating is what breaks the in-app-browser handoff — the whole
     * reason /get stopped being a redirect. See components/GetRedirect.tsx.
     */
    const cta =
      placement === 'hero' ? 'build_plan_hero' : placement === 'preview_tile' ? 'app_card' : 'build_plan';
    track('tool_cta_clicked', { tool: 'offer', placement, cta, destination });
    track('offer_tool_cta_clicked', { salary: Math.round(salary / 10000) * 10000, state: jobState, placement });

    window.location.href = destination;
  }, [salary, jobState, shownInputs, city, rentMonthly]);

  const hasResults = !!calc;

  // A result is on screen, whoever put it there. See lib/tool-funnel.ts.
  useResultShown('offer', hasResults, campaign, { headline });

  /**
   * Fourth step of the funnel, fired once: the visitor did something, and there
   * is a result.
   *
   * ONE DEFINITION FOR EVERY SOURCE. This used to wait on the tax lookup, which
   * meant organic and campaign sessions were counting different things — a
   * network round-trip in one, a keystroke in the other — and a channel test
   * comparing them would have been comparing two metrics that happen to share a
   * name. Nothing downstream of this event can be read across sources unless
   * the gate is identical, and that is the whole point of running the test.
   *
   * Field change rather than result-rendered, because the campaign hero renders
   * a complete result before anybody has touched it. `tool_result_shown` above
   * keeps that moment for the funnel spec.
   *
   * "Field change" includes a document that parsed. Someone who uploads their
   * offer letter and lets the parser fill six fields has done the highest-intent
   * thing available on this page, and the old gate scored them as zero
   * engagement until they happened to edit something afterwards.
   */
  /**
   * THRESHOLD, raised Oct 18 2026. Previously `hasResults && fieldChangeCount > 0`
   * — one keystroke. That made "completed" mean "typed one number", which is
   * not something to optimise an ad account against: it teaches the platform
   * to buy people who tap a calculator and leave.
   *
   * Now: a result on screen, the visitor has touched something, a base salary,
   * and at least one of match / bonus / equity / state — the point at which the
   * total package stops being the salary with defaults bolted on.
   *
   * Read as "the visitor touched it", NOT "it has a value". The first version
   * of this checked values and did nothing at all: matchRatePct defaults to
   * 100 and matchUpToPct to 6, so the match test was true from mount and a
   * salary alone still completed. Browser-tested, which is the only reason it
   * was caught — the unit tests read the source, not the behaviour.
   *
   * An upload counts: applyParsed calls markEngaged, and someone who hands
   * over the letter has supplied more than someone typing one field.
   *
   * This is the third definition of tool_completed in three weeks (fired on
   * load, then on first field change, now this). Nothing before each change
   * date is comparable; the dashboard descriptions carry the dates.
   */
  const QUALIFYING_EXTRAS = ['match_rate_pct', 'match_up_to_pct', 'bonus_pct', 'rsu_annual', 'state'];
  const extrasFilled = QUALIFYING_EXTRAS.filter((f) => touchedFieldsRef.current.has(f)).length;
  const viaUpload = firstTrigger === 'upload';
  const analysisComplete =
    hasResults && fieldChangeCount > 0 && salary > 0 && (extrasFilled > 0 || viaUpload);
  /**
   * Per SESSION, not per mount. The ref alone re-armed on every reload, so one
   * sitting with a refresh in it reported two completions — and cost per
   * completion divides by that number. See lib/tool-funnel.ts.
   */
  const toolCompletedRef = useRef(false);
  useEffect(() => {
    if (analysisComplete && !toolCompletedRef.current && claimToolCompletion('offer')) {
      toolCompletedRef.current = true;
      // `campaign` only on campaign sessions, so the organic event stays
      // byte-identical to what every saved dashboard already reads — and the
      // two gates above can still be told apart when they need to be.
      track('tool_completed', {
        tool: 'offer',
        run_index: nextRunIndex('offer'),
        // `trigger` and `fields_changed` stay: saved insights read them.
        trigger: firstTrigger ?? 'field_change',
        fields_changed: fieldChangeCount,
        // Distinct fields with a value, not edits — see touchedFieldsRef.
        fields_filled: 1 + extrasFilled,
        seconds_since_view: Math.round((Date.now() - viewedAtRef.current) / 1000),
        via: firstTrigger === 'upload' ? 'upload' : 'typed',
        // Which result the visitor is looking at when it completes: the package once part of it is entered,
        // take-home when the qualifying field was the state alone.
        headline,
        ...(campaign ? { campaign: true } : {}),
      });
      // The CTA leads with the employer match where there is one, and falls
      // back to total-package uplift otherwise, so the Leap reported here is
      // whichever of those the visitor is actually being shown.
      trackLeapShown(
        shown && shown.annual401kMatch > 0
          ? { tool: 'offer', leapType: 'employer_match', leapValueUsd: shown.annual401kMatch / 12 }
          : { tool: 'offer', leapType: 'offer_uplift', leapValueUsd: Math.max(0, (shown?.totalPackage ?? 0) - salary) / 12 }
      );
    }
  }, [analysisComplete, shown, salary, campaign, firstTrigger, fieldChangeCount, extrasFilled, headline]);

  /**
   * The answer: headline, text door, app handoff, share and compare. Directly under the salary card, as on the
   * rent page, so the result and the text button are on the first screen; the seven sections follow as
   * "Refine your package" and every edit there re-renders it. Campaign traffic gets its result in the hero,
   * so there it keeps its old place below the sections.
   */
  const answerCard = calc && shown ? (
    <>
    {/* THE ANSWER, from what the visitor entered. A salary alone gives take-home, the figure every number
        on it is the visitor's own; the package leads only once part of it is entered. The form's example
        bonus and match appear once, in a sentence that says "if" and names them — never as the
        headline. The ad's worked example on a campaign landing is the one exception, labelled as such. */}
    <div id="offer-answer" className="scroll-mt-24 rounded-2xl border border-hairline bg-white px-6 py-8 text-center shadow-card">
      {headline === 'take_home' ? (
        <>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-brand-700">
            On {fc(salary)} you&apos;d keep about
          </p>
          <p className="mt-2 text-[clamp(2.6rem,7vw,3.6rem)] font-extrabold leading-none tracking-[-0.03em] text-ink tabular-nums">
            {fc(shown.takeHomeMonthly)}
            <span className="text-[0.4em] font-bold tracking-normal text-subtle">/mo</span>
          </p>
          <p className="mt-2 text-[13px] text-subtle">after tax{jobState ? ` in ${jobState}` : ''}</p>
          {exampleLine && (
            <p className="mx-auto mt-4 max-w-md text-[14px] leading-relaxed text-subtle">{exampleLine}</p>
          )}
        </>
      ) : (
        <>
          {headline === 'example' && (
            <p className="mb-3 inline-block rounded-full bg-canvas px-3 py-1 text-[12px] font-semibold text-subtle">
              Example from the ad — replace with your numbers
            </p>
          )}
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-brand-700">
            {headline === 'example' ? 'This example offer is worth' : 'Your offer is worth about'}
          </p>
          <p className="mt-2 text-[clamp(2.6rem,7vw,3.6rem)] font-extrabold leading-none tracking-[-0.03em] text-ink tabular-nums">
            {fc(shown.totalPackage)}
          </p>
          {headline === 'package' && (
            <p className="mt-2 text-[14px] text-subtle">{listParts(['base', ...packageParts])}</p>
          )}
          {shown.totalPackage > salary && (
            <p className="mt-3 text-[15px] text-subtle">
              <span className="font-bold text-brand-700">
                +{Math.round(((shown.totalPackage - salary) / salary) * 100)}% more
              </span>{' '}
              than the {fc(salary)} base{headline === 'example' ? '' : ' they quoted you'}
            </p>
          )}
          <p className="mt-1.5 text-[13px] text-subtle">
            You&apos;d keep about {fc(shown.takeHomeMonthly)}/mo after tax
          </p>
        </>
      )}

      {/* THE ASK, directly under the number that earns it.
          Measured 18 Oct on the canonical page at 414x896: the only app
          handoff sat 5.6 screens down — 29% of a 19.5-screen page, below
          the share button and the compare prompt. 86 people reached the
          result and none pressed it. Paid search lands here, so this is
          the layout that matters now; the campaign variant already got
          the same treatment in its hero.

          No sub-line time claim. The spec asked for "About five minutes"
          unless PostHog's onboarding median exceeded it — measured 434s
          (7.2 min) from signup_started to onboarding_completed over the
          last 60 days, so the claim is dropped rather than shipped
          knowingly wrong. */}
      <div className="mt-5">
        {/* `h-auto whitespace-normal` because the shared Button forces
            `nowrap` and a fixed height: at 375px this label needs 297px in a
            277px button and was cut off at both ends — the main conversion
            button on the most-used tool, unreadable on a phone. It wraps to a
            second line there instead. */}
        <Button
          onClick={() => handleSignUp('button')}
          className="h-auto w-full whitespace-normal bg-[#386641] py-3.5 text-[15px] font-bold leading-snug text-white hover:bg-[#2d5235]"
        >
          Save my numbers and see what to do first →
        </Button>
        <p className="mt-2 text-center text-[13.5px] text-subtle">
          Free. Your match, buffer and the first move, in dollars.
        </p>
      </div>

      {/* Share belongs with the number it's about — this is peak
          "wait, really?". Five blocks later, past the CTA, it wasn't. */}
      {shown.totalPackage > salary && (
        <div className="mt-5 border-t border-hairline pt-4">
          <OfferShareCard
            page={page}
            upliftPct={((shown.totalPackage - salary) / salary) * 100}
            compare={shareCompare}
            shareUrl={shareUrl}
            shareText={shareText}
            trigger={
              <button
                type="button"
                onClick={() => track('offer_share_card_opened', { page })}
                className="-my-2 inline-flex min-h-11 items-center text-sm font-bold text-brand-700 underline underline-offset-4 hover:text-brand-800"
              >
                {shareCompare ? 'Share the comparison without showing your salary →' : 'Share this without showing your salary →'}
              </button>
            }
          />
        </div>
      )}
    </div>
    </>
  ) : null;

  return (
    <div className="w-full max-w-[600px] mx-auto">
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{announcement}</div>

      {/* Running total: a PROGRESS indicator while filling the form, not the
          conclusion. Deliberately drops the "+$X more" delta — that framing
          belongs to the answer card below, and showing both spoiled the reveal
          before the user reached it. Sticky, so it follows you through seven
          sections of inputs. */}
      {/* No running total in campaign mode.
          It is a progress indicator for somebody working down seven sections,
          and campaign traffic opens on the finished number instead. Left in, it
          covered the headline and — worse — disagreed with it: the sticky bar
          reads totalPackage, which excludes the example's equity, so the screen
          showed $71,920 nine pixels above a card saying $78,500. */}
      {!campaign && hasResults && shown && (
        <div className="sticky top-[86px] z-20 mb-4 flex items-center justify-between gap-3 rounded-xl bg-brand-800 px-4 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-white/75">
            Package so far
          </span>
          <span className="text-base font-extrabold text-[#A7C957] tabular-nums">
            {fc(shown.totalPackage)}
          </span>
        </div>
      )}

      {campaign ? (
        <OfferCampaignHero
          salaryInput={salaryInput}
          salary={salary}
          equityAnnual={shownInputs.rsuAnnual}
          calc={shown}
          headline={headline}
          exampleLine={exampleLine}
          onSalaryChange={(raw) => {
            const digits = raw.replace(/[^0-9]/g, '');
            setSalaryInput(digits ? Number(digits).toLocaleString() : '');
            const newSalary = digits ? Number(digits) : 0;
            setSalary(newSalary);
            if (newSalary > 0) trackFieldChange('salary', newSalary);
          }}
          onUploadClick={jumpToUpload}
          ctaSlot={
            <div>
              <Button
                onClick={() => handleSignUp('hero')}
                className="w-full bg-[#386641] py-3.5 text-[15px] font-bold text-white hover:bg-[#2d5235]"
              >
                Build my plan on this salary →
              </Button>
              <p className="mt-2 text-center text-[12.5px] text-subtle">Free · 2 minutes · No credit card.</p>
            </div>
          }
          shareSlot={
            shown && shown.totalPackage > salary ? (
              <OfferShareCard
                page={page}
                upliftPct={((shown.totalPackage - salary) / salary) * 100}
                compare={shareCompare}
                shareUrl={shareUrl}
                shareText={shareText}
                trigger={
                  <button
                    type="button"
                    onClick={() => track('offer_share_card_opened', { page, placement: 'campaign_hero' })}
                    className="flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-[#386641] px-4 py-3 text-[15px] font-bold text-[#386641] transition hover:bg-[#386641] hover:text-white"
                  >
                    Share this without showing your salary →
                  </button>
                }
              />
            ) : null
          }
        />
      ) : (
        <>
      {/* ── The first screen ────────────────────────────────────────────────
          Ad traffic from a phone used to land on two upload buttons and a
          PDF/PNG/JPG disclaimer. Measured on the live page at 375x812: the
          upload block ran from 461px to past the fold, both buttons above it,
          and the salary field sat at 987px — 175px out of sight. Every control
          a visitor could reach asked for a document most of them did not have,
          and the escape hatch was a sentence of body copy underneath two
          buttons.

          One number is genuinely enough. A bare salary already produces the
          package, the take-home, the match to capture and the counters worth
          asking for; the defaults behind it are the same ones the sections
          below start from. So the first thing on the page is the one field
          that needs nothing looked up, and the upload becomes what it always
          was — a shortcut for the minority holding the letter. */}
      <div className="mb-4 rounded-2xl border border-hairline bg-white px-5 py-6 shadow-card sm:px-6">
        <Label htmlFor="offer-salary" className="mb-1.5 block text-sm font-semibold text-gray-700">
          Base salary in the offer
        </Label>
        <div className="relative">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-gray-500">$</span>
          <Input
            id="offer-salary"
            ref={salaryRef}
            /* 62,000, not 150,000. The Yik Yak campaign's creative opens
               "Your offer says $62k", and the audience there skews students
               and new grads. A placeholder at 2.4x the number they just read
               says "this is not built for you" in the first field on the
               first screen. */
            type="text" inputMode="numeric" placeholder="e.g. 62,000"
            value={salaryInput}
            onChange={e => {
              const raw = e.target.value.replace(/[^0-9]/g, '');
              setSalaryInput(raw ? Number(raw).toLocaleString() : '');
              const newSalary = raw ? Number(raw) : 0;
              setSalary(newSalary);
              if (newSalary > 0) trackFieldChange('salary', newSalary);
            }}
            className="h-14 pl-9 text-2xl font-bold tracking-[-0.02em] text-[#386641] border-[#386641] focus-visible:ring-[#386641]"
          />
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-gray-500">
            per year
          </span>
        </div>

        {showSalaryHint && salary <= 0 && (
          <p className="mt-1.5 text-[13px] font-medium text-[#386641]">
            Start with the base salary from the letter.
          </p>
        )}

        <button
          type="button"
          onClick={revealAnswer}
          className="mt-3 w-full rounded-xl bg-[#386641] py-4 text-[17px] font-bold text-white transition hover:bg-[#2d5a26]"
        >
          See what it&apos;s really worth →
        </button>

        {/* The ad's own arithmetic, shown as somebody else's offer.
            Someone arriving from the campaign has just read "$62k … worth
            ~$78.5k … the other $16.5k" and has about two seconds to decide the
            page is the thing that said it. Every figure is computed by the
            same function that prices a real offer, so it cannot drift away
            from what this tool would actually report — and example.test.ts
            fails if it stops matching the creative. */}
        {/* Until there is a salary of their own: once there is, the result sits directly below and this would be
            somebody else's offer standing between the visitor and theirs. */}
        {salary <= 0 && (
        <p className="mt-4 rounded-xl bg-canvas px-4 py-3 text-center text-[13.5px] leading-relaxed text-subtle">
          A {fc(EXAMPLE.salary)} offer with a {EXAMPLE.bonusPct}% bonus, a{' '}
          {EXAMPLE.matchUpToPct}% match and {fc(EXAMPLE.equity)} of equity comes out at{' '}
          <strong className="font-bold text-ink">{fc(EXAMPLE.total)}</strong>. That is{' '}
          {fc(EXAMPLE.found)} most people never add up.
        </p>
        )}

        {/* The upload, demoted to one line. It is a shortcut, and it reads as
            one now rather than as the price of entry. */}
        <p className="mt-4 text-center text-[15px] text-subtle">
          Have the offer letter?{' '}
          <button
            type="button"
            onClick={jumpToUpload}
            className="font-semibold text-brand-700 underline underline-offset-[3px]"
          >
            Upload it and skip the typing.
          </button>
        </p>

        {/* No trust pill here: the page already carries "Free · No account
            required" above the H1, and two of them in one screen reads as
            protesting too much. */}
      </div>
        </>
      )}

      {!campaign && answerCard && <div className="mb-4">{answerCard}</div>}

      {(uploadOpen || letterUploaded) && (
        <div id="offer-upload" className="scroll-mt-24">
          <OfferLetterUpload onParsed={applyParsed} formAbove />
        </div>
      )}

      {benefitsUploaded && (
        /* The one assumption the benefits path makes, stated in plain words.
           A guide lists every plan — the one under test had three medical
           options at $78, $164 and $286 — and cannot know which the reader
           elected. The HSA-eligible plan is chosen because it is the only one
           carrying an employer HSA figure, so the premium and the HSA describe
           one coherent scenario rather than two unrelated ones. The quote in
           each field's tooltip names the plan. */
        <div className="mb-4 rounded-2xl border border-[#386641]/25 bg-white px-5 py-3.5">
          <p className="text-[13px] leading-relaxed text-gray-700">
            <span className="font-semibold text-[#111827]">A note on which plan.</span> Guides list
            every plan and cannot know which you picked, so the premium and HSA above are for the
            HSA-eligible one. If you are on a different plan, change them.
          </p>
        </div>
      )}

      {letterUploaded && missingAsks.length > 0 && (
        <div className="mb-4 rounded-2xl border-2 border-[#A7C957] bg-[#A7C957]/[0.12] px-5 py-4">
          {/* True whichever documents were read, and whether one or both were.
              "Your letter did not mention everything" is a claim about a
              document that may not have been uploaded at all. */}
          <p className="text-sm font-bold text-[#111827]">Some numbers are still missing.</p>
          <p className="mt-1 text-[13px] leading-relaxed text-gray-700">
            {missingAsks.length === 1 ? 'It is' : 'These are'} left out of the total rather than
            guessed, so the number below is lower than your real package. Add what you know — each
            field is marked.
          </p>
          {/* A list, not a sentence. On a letter that states only salary and
              location — which is what a real scanned one did — six missing
              terms strung together with commas is a paragraph nobody finishes
              reading, and the whole point is that they act on it. */}
          {benefitsUploaded && missingAsks.some((a) => a.mark === 'hsaMonthly' || a.mark === 'healthcarePremium') && (
            /* Read a 54-page enterprise guide and this is the common outcome:
               the match comes out clean and these two do not. It is not a
               parsing failure. That guide gives the employer HSA as a matrix
               of plan by coverage level by salary band, and does not print
               premiums at all — it tells you to look them up in Workday.
               Without this line the reader has just uploaded the right
               document and been asked for the same things again. */
            <p className="mt-2 text-[12.5px] leading-relaxed text-gray-600">
              Large guides often give the HSA figure as a table by plan and salary band, and leave
              premiums to your enrolment system entirely. Where that happens there is no single
              number to read, so we ask rather than pick one.
            </p>
          )}

          <ul className="mt-3 flex flex-wrap gap-1.5">
            {missingAsks.map((a) => (
              <li
                key={a.mark}
                className="rounded-full border border-[#386641]/25 bg-white px-2.5 py-1 text-[12.5px] font-semibold text-[#2d5a26]"
              >
                {a.label}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!campaign && calc && (
        <div className="mb-3 mt-8 px-1">
          <h2 className="text-lg font-extrabold tracking-[-0.01em] text-ink">Refine your package</h2>
          <p className="mt-0.5 text-[14px] text-subtle">Bonus, match, HSA, equity, PTO, rent. Each change updates the result above.</p>
        </div>
      )}

      {/* ── 1. Base Salary ─────────────────────────────────────────────────── */}
      {/* The salary input itself is in the hero block at the top of the tool,
          not here. This section keeps the number as its headline value and
          owns the one thing that sharpens it — the state the tax is paid in.
          FieldSource still reports when a letter supplied the salary. */}
      <Section num={1} title="Base Salary" subtitle="Entered above. Your work state sharpens the tax on it." annualValue={salary || null}>
        <div className="space-y-4">
          {fromLetter.salary && (
            <p className="text-xs text-gray-500">
              Base salary<FieldSource {...sourceOf('salary')} src={fromLetter.salary} />
            </p>
          )}
          <div>
            <Label htmlFor="offer-state" className="text-sm font-semibold text-gray-700 mb-1.5 block">
              Work state <span className="font-normal text-gray-500">(optional — improves tax accuracy)</span><FieldSource {...sourceOf('jobState')} src={fromLetter.jobState} />
            </Label>
            <Select value={jobState} onValueChange={(val) => {
              setJobState(val);
              trackFieldChange('state', val);
            }}>
              <SelectTrigger id="offer-state"><SelectValue placeholder="— select state —" /></SelectTrigger>
              <SelectContent>
                {US_STATES.map(s => <SelectItem key={s.code} value={s.code}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {jobState && NO_INCOME_TAX_STATES.has(jobState) && (
              <p className="text-xs text-[#386641] font-semibold mt-1">No state income tax ✓</p>
            )}
          </div>
          {calc && (
            <div className="flex items-center justify-between bg-green-50 border border-[#A7C957] rounded-xl px-4 py-3">
              <span className="text-sm text-[#386641]">
                {taxLoading ? 'Calculating take-home…' : `Est. monthly take-home${!taxResult ? ' (approx.)' : ''}`}
              </span>
              <span className="text-xl font-extrabold text-gray-900">{fc(calc.takeHomeMonthly)}<span className="text-sm font-medium text-gray-500">/mo</span></span>
            </div>
          )}
        </div>
      </Section>

      {salary > 0 && (<>
      {/* ── 2. Bonus ──────────────────────────────────────────────────────── */}
      <Section num={2} title="Bonus Target" subtitle="Annual performance bonus — not guaranteed but real comp" annualValue={calc?.annualBonus} example={!touched.bonusPct && !fromLetter.bonusPct}>
        {(() => {
          const view = termView.bonus ?? (entered.has('bonusPct') ? 'summary' : 'ask');
          const answer = (a: 'yes' | 'different' | 'no') =>
            track('offer_example_answered', { tool: 'offer', term: 'bonus', answer: a, ...(a === 'yes' ? { value: EXAMPLE_BONUS_PCT } : {}) });
          if (view === 'ask') {
            return (
              <TermQuestion
                question={<>Does your offer have a {EXAMPLE_BONUS_PCT}% target bonus?</>}
                differentLabel="Different amount"
                noLabel="No bonus"
                onYes={() => {
                  setBonusPct(EXAMPLE_BONUS_PCT); touch('bonusPct'); answer('yes');
                  trackFieldChange('bonus_pct', EXAMPLE_BONUS_PCT); showTerm('bonus', null);
                }}
                onDifferent={() => {
                  if (bonusPct <= 0) setBonusPct(EXAMPLE_BONUS_PCT);
                  answer('different'); showTerm('bonus', 'edit');
                }}
                onNo={() => {
                  setBonusPct(0); touch('bonusPct'); answer('no');
                  trackFieldChange('bonus_pct', 0); showTerm('bonus', null);
                }}
              />
            );
          }
          if (view === 'summary') {
            return (
              <TermSummary label={<>Bonus<FieldSource {...sourceOf('bonusPct')} src={fromLetter.bonusPct} /></>} onChange={() => {
                track('offer_example_reopened', { tool: 'offer', term: 'bonus' }); showTerm('bonus', 'ask');
              }}>
                {bonusPct > 0 && calc ? <>{bonusPct}% target, {fc(calc.annualBonus)}/yr</> : 'none'}
              </TermSummary>
            );
          }
          return (
            <div>
              <div className="flex justify-between mb-2">
                <Label className="text-sm font-semibold text-gray-700">Target bonus<FieldSource {...sourceOf('bonusPct')} src={fromLetter.bonusPct} /></Label>
                <span className="text-lg font-extrabold text-gray-900">{bonusPct}%</span>
              </div>
              <input type="range" min={0} max={50} step={5} value={bonusPct} aria-label="Target bonus, percent of salary" aria-valuetext={`${bonusPct} percent`} onChange={e => {
                const newVal = Number(e.target.value);
                setBonusPct(newVal);
                touch('bonusPct');
                trackFieldChange('bonus_pct', newVal);
              }}
                className="w-full accent-[#386641] cursor-pointer" />
              <div className="flex justify-between text-xs text-gray-500 mt-1"><span>0%</span><span>Typical: 10–20%</span><span>50%</span></div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-sm text-gray-500">{calc && bonusPct > 0 ? <>At target: <strong className="text-gray-900">{fc(calc.annualBonus)}/yr</strong></> : 'Slide to the bonus in your letter.'}</p>
                <button type="button" onClick={() => {
                  if (!entered.has('bonusPct')) { touch('bonusPct'); trackFieldChange('bonus_pct', bonusPct); }
                  showTerm('bonus', null);
                }} className="min-h-10 shrink-0 rounded-lg bg-[#386641] px-4 text-[13.5px] font-bold text-white hover:bg-[#2d5a26]">Done</button>
              </div>
            </div>
          );
        })()}
      </Section>

      {/* ── 3. 401k match ─────────────────────────────────────────────────── */}
      <Section num={3} title="401k Match" subtitle="Free money — often the most-missed line in an offer" annualValue={calc?.annual401kMatch} example={!touched.matchRatePct && !touched.matchUpToPct && !fromLetter.matchRatePct}>
        {(() => {
          const matchAnswered = entered.has('matchRatePct') || entered.has('matchUpToPct');
          const view = termView.match ?? (matchAnswered ? 'summary' : 'ask');
          const answer = (a: 'yes' | 'different' | 'no') =>
            track('offer_example_answered', { tool: 'offer', term: 'match', answer: a, ...(a === 'yes' ? { value: EXAMPLE_MATCH_RATE_PCT, up_to: EXAMPLE_MATCH_UP_TO_PCT } : {}) });
          // One field reported per answer, not two: confirming the formula is one answer, and fields_filled counts answers.
          const record = (rate: number, upTo: number) => {
            setMatchRatePct(rate); setMatchUpToPct(upTo); touch('matchRatePct'); touch('matchUpToPct');
            trackFieldChange('match_rate_pct', rate);
          };
          const formula = (rate: number, upTo: number) =>
            rate === 100 ? <>dollar for dollar, up to {upTo}% of salary</> : <>{rate}% of what you put in, up to {upTo}% of salary</>;
          if (view === 'ask') {
            return (
              <TermQuestion
                question={<>Does your offer match your 401(k) {formula(EXAMPLE_MATCH_RATE_PCT, EXAMPLE_MATCH_UP_TO_PCT)}?</>}
                differentLabel="Different match"
                noLabel="No match"
                onYes={() => { record(EXAMPLE_MATCH_RATE_PCT, EXAMPLE_MATCH_UP_TO_PCT); answer('yes'); showTerm('match', null); }}
                onDifferent={() => {
                  if (matchRatePct <= 0 && matchUpToPct <= 0) { setMatchRatePct(EXAMPLE_MATCH_RATE_PCT); setMatchUpToPct(EXAMPLE_MATCH_UP_TO_PCT); }
                  answer('different'); showTerm('match', 'edit');
                }}
                onNo={() => { record(0, 0); answer('no'); showTerm('match', null); }}
              />
            );
          }
          if (view === 'summary') {
            return (
              <>
                <TermSummary label={<>401(k) match<FieldSource {...sourceOf('matchRatePct')} src={fromLetter.matchRatePct} /></>} onChange={() => {
                  track('offer_example_reopened', { tool: 'offer', term: 'match' }); showTerm('match', 'ask');
                }}>
                  {matchRatePct > 0 && matchUpToPct > 0 && calc ? <>{formula(matchRatePct, matchUpToPct)}, {fc(calc.annual401kMatch)}/yr</> : 'none'}
                </TermSummary>
                {calc && calc.annual401kMatch > 0 && (
                  <p className="text-sm text-gray-500 mt-2">Contribute at least {matchUpToPct}% to collect all of it.</p>
                )}
              </>
            );
          }
          return (
            <div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm font-semibold text-gray-700 mb-1.5 block">Match rate<FieldSource {...sourceOf('matchRatePct')} src={fromLetter.matchRatePct} /></Label>
                  <div className="relative">
                    <Input type="text" inputMode="numeric" placeholder="100" value={matchRatePct || ''}
                      onChange={e => {
                        const newVal = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                        setMatchRatePct(newVal);
                        touch('matchRatePct');
                        trackFieldChange('match_rate_pct', newVal);
                      }}
                      className="pr-6" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">%</span>
                  </div>
                </div>
                <div>
                  <Label className="text-sm font-semibold text-gray-700 mb-1.5 block">Up to (% of salary)<FieldSource {...sourceOf('matchUpToPct')} src={fromLetter.matchUpToPct} /></Label>
                  <div className="relative">
                    <Input type="text" inputMode="numeric" placeholder="6" value={matchUpToPct || ''}
                      onChange={e => {
                        const newVal = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                        setMatchUpToPct(newVal);
                        touch('matchUpToPct');
                        trackFieldChange('match_up_to_pct', newVal);
                      }}
                      className="pr-6" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">%</span>
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-sm text-gray-500">
                  {calc && calc.annual401kMatch > 0 ? <>Worth <strong className="text-[#386641]">{fc(calc.annual401kMatch)}/yr</strong> if you contribute {matchUpToPct}%.</> : '100 means a dollar for every dollar you put in.'}
                </p>
                <button type="button" onClick={() => {
                  if (!matchAnswered) { touch('matchRatePct'); touch('matchUpToPct'); trackFieldChange('match_rate_pct', matchRatePct); }
                  showTerm('match', null);
                }} className="min-h-10 shrink-0 rounded-lg bg-[#386641] px-4 text-[13.5px] font-bold text-white hover:bg-[#2d5a26]">Done</button>
              </div>
            </div>
          );
        })()}
      </Section>

      {/* ── 4. Health & Benefits ──────────────────────────────────────────── */}
      <Section num={4} title="Health & Benefits" subtitle="Employer HSA contribution and your healthcare premium" annualValue={calc ? calc.annualHsa + calc.annualHealthcare : null}>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="offer-hsa" className="text-sm font-semibold text-gray-700 mb-1.5 block">Employer HSA / mo<FieldSource {...sourceOf('hsaMonthly')} src={fromLetter.hsaMonthly} /></Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
              <Input id="offer-hsa" type="text" inputMode="numeric" placeholder="0" value={hsaMonthly || ''}
                onChange={e => {
                  const newVal = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                  setHsaMonthly(newVal);
                  if (newVal > 0) trackFieldChange('hsa_monthly', newVal);
                }} className="pl-6" />
            </div>
          </div>
          <div>
            <Label htmlFor="offer-premium" className="text-sm font-semibold text-gray-700 mb-1.5 block">Your healthcare premium / mo<FieldSource {...sourceOf('healthcarePremium')} src={fromLetter.healthcarePremium} /></Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
              <Input id="offer-premium" type="text" inputMode="numeric" placeholder="0" value={healthcarePremium || ''}
                onChange={e => {
                  const newVal = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                  setHealthcarePremium(newVal);
                  if (newVal > 0) trackFieldChange('healthcare_premium', newVal);
                }} className="pl-6" />
            </div>
          </div>
        </div>
      </Section>

      {/* ── 5. Equity ─────────────────────────────────────────────────────── */}
      <Section num={5} title="Equity" subtitle="RSUs and ESPP — often the biggest gap between base and total comp" annualValue={calc ? rsuAnnual + calc.annualEspp : null}>
        <div className="space-y-4">
          <div>
            <Label htmlFor="offer-rsu" className="text-sm font-semibold text-gray-700 mb-1 block">RSU grant — annual vesting value<FieldSource {...sourceOf('rsuAnnual')} src={fromLetter.rsuAnnual} /></Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
              <Input id="offer-rsu" type="text" inputMode="numeric" placeholder="0" value={rsuAnnual || ''}
                onChange={e => {
                  const newVal = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                  setRsuAnnual(newVal);
                  if (newVal > 0) trackFieldChange('rsu_annual', newVal);
                }} className="pl-6" />
            </div>
            <p className="text-xs text-gray-500 mt-1">Total grant ÷ vesting years. E.g. $100k over 4 years = $25,000/yr</p>
          </div>
          {/* Signing bonus.
              Kept out of the per-year package on purpose — it is paid once, so
              folding it in would make year one right and every year after it
              wrong by exactly this amount. It gets its own line and its own
              first-year total instead. */}
          <div>
            <Label htmlFor="offer-signing" className="text-sm font-semibold text-gray-700 mb-1 block">Signing bonus<FieldSource {...sourceOf('signingBonus')} src={fromLetter.signingBonus} /></Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
              <Input id="offer-signing" type="text" inputMode="numeric" placeholder="0" value={signingBonus || ''}
                onChange={e => {
                  const newVal = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                  setSigningBonus(newVal);
                  if (newVal > 0) trackFieldChange('signing_bonus', newVal);
                }} className="pl-6" />
            </div>
            <p className="text-xs text-gray-500 mt-1">Paid once, taxed as income. Shown separately from the yearly package.</p>
          </div>
          <button type="button" onClick={() => {
            const newVal = !showEspp;
            setShowEspp(newVal);
            trackEsppToggle(newVal);
          }}
            className="-my-2 flex min-h-11 cursor-pointer items-center gap-1 border-none bg-transparent text-sm font-semibold text-[#386641]">
            {showEspp ? '▾' : '▸'} Employee Stock Purchase Plan (ESPP)
          </button>
          {showEspp && (
            <div className="grid grid-cols-2 gap-3 pl-3 border-l-2 border-green-100">
              <div>
                <Label className="text-xs font-semibold text-gray-600 mb-1 block">Your contribution %</Label>
                <div className="relative">
                  <Input type="text" inputMode="numeric" placeholder="10" value={esppContrib || ''}
                    onChange={e => {
                      const newVal = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                      setEsppContrib(newVal);
                      touch('esppContrib');
                      trackFieldChange('espp_contrib_pct', newVal);
                    }} className={cn('pr-6 text-sm', example('esppContrib'))} />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs">%</span>
                </div>
              </div>
              <div>
                <Label className="text-xs font-semibold text-gray-600 mb-1 block">Discount %<FieldSource {...sourceOf('esppDiscount')} src={fromLetter.esppDiscount} /></Label>
                <div className="relative">
                  <Input type="text" inputMode="numeric" placeholder="15" value={esppDiscount || ''}
                    onChange={e => {
                      const newVal = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                      setEsppDiscount(newVal);
                      touch('esppDiscount');
                      trackFieldChange('espp_discount_pct', newVal);
                    }} className={cn('pr-6 text-sm', example('esppDiscount'))} />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs">%</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </Section>

      {/* ── 6. PTO ────────────────────────────────────────────────────────── */}
      <Section num={6} title="Time Off" subtitle="PTO above the US average (15 days) has real dollar value" annualValue={calc && calc.ptoValue > 0 ? calc.ptoValue : null}>
        <div>
          <div className="flex justify-between mb-2">
            <Label htmlFor="offer-pto" className="text-sm font-semibold text-gray-700">PTO days offered<FieldSource {...sourceOf('ptoDays')} src={fromLetter.ptoDays} /></Label>
            <span className={cn('text-lg font-extrabold text-gray-900', example('ptoDays'))}>{ptoDays} days</span>
          </div>
          <input id="offer-pto" type="range" min={0} max={40} step={1} value={ptoDays} aria-valuetext={`${ptoDays} days`} onChange={e => {
            const newVal = Number(e.target.value);
            setPtoDays(newVal);
            touch('ptoDays');
            trackFieldChange('pto_days', newVal);
          }}
            className="w-full accent-[#386641] cursor-pointer" />
          <div className="flex justify-between text-xs text-gray-500 mt-1"><span>0</span><span>US avg: 15 days</span><span>40</span></div>
          {calc && salary > 0 && (
            <p className="text-sm text-gray-500 mt-2">
              Daily rate: {fc(salary / 260)}.{' '}
              {ptoDays > MARKET_PTO_DAYS
                ? <><strong className="text-[#386641]">{ptoDays - MARKET_PTO_DAYS} days above market</strong> = {fc(calc.ptoValue)}/yr extra value.</>
                : ptoDays === MARKET_PTO_DAYS ? 'At US market average.'
                : <strong className="text-red-500">{MARKET_PTO_DAYS - ptoDays} days below market.</strong>}
            </p>
          )}
        </div>
      </Section>

      {/* ── 7. Housing ────────────────────────────────────────────────────── */}
      <Section num={7} title="Where You'll Live" subtitle="Rent as a % of take-home reveals more than the salary alone">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="offer-city" className="text-sm font-semibold text-gray-700 mb-1.5 block">City / Metro</Label>
            <Select value={city} onValueChange={(val) => {
              setCity(val);
              trackFieldChange('city', val);
            }} disabled={!jobState || loadingMetros}>
              <SelectTrigger id="offer-city"><SelectValue placeholder={loadingMetros ? "Loading..." : jobState ? "— select city —" : "— select state first —"} /></SelectTrigger>
              <SelectContent>
                {metroOptions.map(opt => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="offer-rent" className="text-sm font-semibold text-gray-700 mb-1.5 block">Expected rent / mo</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
              <Input id="offer-rent" type="text" inputMode="numeric" placeholder="0" value={rentMonthly || ''}
                onChange={e => {
                  const newVal = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                  setRentMonthly(newVal);
                  if (newVal > 0) trackFieldChange('rent_monthly', newVal);
                }} className="pl-6" />
            </div>
          </div>
        </div>
        {calc && rentMonthly > 0 && calc.rentPct !== null && (
          <div className="space-y-3 mt-3">
            <div className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              calc.rentPct <= 30 ? 'bg-green-50 text-[#386641] border border-[#A7C957]'
              : calc.rentPct <= 35 ? 'bg-yellow-50 text-yellow-700 border border-yellow-300'
              : 'bg-red-50 text-red-700 border border-red-300'
            }`}>
              {calc.rentPct}% of take-home — {calc.rentPct <= 30 ? 'healthy range ✓' : calc.rentPct <= 35 ? 'a bit stretched' : 'over the 35% threshold'}
            </div>

            {/* A warning with nowhere to go is just a scold. Over 35% we hand
                them the rent tool, pre-filled with what they've already typed. */}
            {calc.rentPct > 35 && (
              <a
                href={`/how-much-rent-can-i-afford?salary=${Math.round(salary)}`}
                onClick={() => track('tool_cross_sell_clicked', { from: 'offer', to: 'rent' })}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#A7C957] bg-green-50 px-4 py-3 transition hover:border-[#386641]"
              >
                <span className="text-sm text-gray-700">
                  Find the rent you can actually afford on this offer
                </span>
                <span className="shrink-0 text-sm font-bold text-[#386641]">Open →</span>
              </a>
            )}

            {city && (
              <div className="border-t border-gray-100 pt-3 mt-3 space-y-2">
                {loadingMarketRent ? (
                  <p className="text-sm text-gray-600">Loading market rent data for {city}...</p>
                ) : marketRentData ? (
                  <>
                    <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
                      <p className="text-xs text-blue-900 mb-2">
                        <strong>What's out there:</strong> Typical rents in {city} are around <strong>${marketRentData.marketLow}–${marketRentData.marketHigh}/month.</strong>
                      </p>
                      <p className="text-xs text-blue-800">
                        {marketRentComparison === 'above' ? (
                          <>
                            <strong>Reality check:</strong> Typical rents run higher than your safe range (28–35% of take-home). Many people get roommates or trade space for flexibility.
                          </>
                        ) : marketRentComparison === 'below' ? (
                          <>
                            <strong>Good news:</strong> Typical rents fall below your safe range — you may have more room to save or upgrade your living space.
                          </>
                        ) : (
                          <>
                            <strong>Heads up:</strong> Typical rents overlap your safe range — being intentional about location and space tradeoffs matters.
                          </>
                        )}
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-gray-500">Could not load market data for {city}.</p>
                )}
              </div>
            )}
          </div>
        )}
      </Section>

      {/* ── Full package breakdown ─────────────────────────────────────────── */}
      {calc && shown && (
        <div className="space-y-3 mb-3">
          {campaign && answerCard}

          {/* Package card */}
          <div className="bg-[#1a2e1a] rounded-2xl px-6 py-5">
            <div className="text-[10px] text-white/60 font-bold uppercase tracking-widest mb-4">Your full package</div>
            {/* Each label opens a one-paragraph explanation of its number —
                tap, not hover, because most visitors are on a phone. From the
                Purdue career-center tester: "if I clicked on the Equity box…
                it would tell me more about how equity is factored in." */}
            {[
              { id: 'base', label: 'Base salary', value: salary,
                explain: <>The salary in the letter, before tax. It is usually 70% to 90% of what an offer is worth, which is why the rows below exist. Take-home after federal, state and FICA is worked out separately, further down.</> },
              { id: 'bonus', label: `Bonus target (${shownInputs.bonusPct}%)`, value: shown.annualBonus, show: shownInputs.bonusPct > 0,
                explain: <>Salary × the {shownInputs.bonusPct}% target. A target, not a promise: most bonuses depend on how the company and you perform, so this assumes it pays out in full. Taxed as income when it is paid.</> },
              { id: 'match', label: `401k match`, value: shown.annual401kMatch, show: shownInputs.matchUpToPct > 0,
                explain: <>Employer money you get only if you contribute. Up to {shownInputs.matchUpToPct}% of salary, matched at {shownInputs.matchRatePct}% — so this assumes you put in at least {shownInputs.matchUpToPct}%. Contribute less and you leave the difference behind; the match never backfills.</> },
              { id: 'hsa', label: 'Employer HSA', value: shown.annualHsa, show: shownInputs.hsaMonthly > 0,
                explain: <>What the employer puts into your health savings account: the monthly figure × 12. It comes with a high-deductible health plan, is yours to keep if you leave, and is not taxed going in or coming out for medical costs.</> },
              { id: 'premium', label: 'Healthcare premium', value: shown.annualHealthcare, show: shownInputs.healthcarePremium > 0,
                explain: <>What comes out of your paycheck for health insurance, × 12. A cost, so it reduces the package — two offers with the same salary can differ by thousands here.</> },
              { id: 'equity', label: 'RSUs (annual vesting)', value: shownInputs.rsuAnnual, show: shownInputs.rsuAnnual > 0,
                explain: <>The equity that vests in a year, at the value the letter states. Counted at face value: on the day it vests the shares can be worth more or less, and the value is taxed as income then. If the grant vests over four years, this is one year of it.</> },
              { id: 'espp', label: 'ESPP discount', value: shown.annualEspp, show: shownInputs.showEspp && shown.annualEspp > 0,
                explain: <>Only the discount counts, not the shares: salary × the {shownInputs.esppContrib}% you contribute × the {shownInputs.esppDiscount}% discount. That is the money you make by buying company stock below market, if you sell when you can.</> },
              { id: 'pto', label: `PTO (+${shownInputs.ptoDays - MARKET_PTO_DAYS} days)`, value: shown.ptoValue, show: shown.ptoValue > 0,
                explain: <>Days off above the {MARKET_PTO_DAYS}-day norm, valued at a day of your pay — salary ÷ 260 working days. Paid time off is pay for days you do not work, so extra days are worth real money.</> },
              // The two terms most offers have and most visitors have not typed: named, not guessed.
              { id: 'bonus_missing', label: 'Bonus target', value: 0, show: !campaignDemo && !entered.has('bonusPct'), missing: true },
              { id: 'match_missing', label: '401k match', value: 0, show: !campaignDemo && !entered.has('matchRatePct') && !entered.has('matchUpToPct'), missing: true },
            ].filter(r => r.show !== false).map((row, i, arr) => {
              const border = i < arr.length - 1 ? 'border-b border-white/5' : ''
              if (row.missing || !row.explain) {
                return (
                  <div key={row.id} className={`flex justify-between items-baseline py-1.5 ${border}`}>
                    <span className="text-sm text-white/50">{row.label}</span>
                    <span className="text-xs italic text-white/50">not entered yet</span>
                  </div>
                )
              }
              return (
                <ExplainRow
                  key={row.id}
                  tool="offer"
                  row={row.id}
                  tone="dark"
                  className={`py-1.5 ${border}`}
                  labelClassName={`text-sm ${i === 0 ? 'text-white/90' : 'text-white/70'}`}
                  label={row.label}
                  value={
                    <span className={`text-sm font-bold ${row.value < 0 ? 'text-red-400' : i === 0 ? 'text-white/90' : 'text-[#A7C957]'}`}>
                      {row.value < 0 ? `−${fc(row.value)}` : fc(row.value)}
                    </span>
                  }
                  explain={row.explain}
                />
              )
            })}
            <div className="border-t border-white/20 mt-3 pt-3 flex justify-between items-baseline">
              <span className="text-sm font-bold text-white">Total package</span>
              <span className="text-2xl font-black text-[#A7C957]">{fc(shown.totalPackage)}</span>
            </div>
            {/* A signing bonus is not part of what the job pays every year, so
                it sits below the per-year total rather than inside it. Both
                numbers are true; only one of them is true twice. */}
            {signingBonus > 0 && (
              <div className="mt-3 border-t border-white/10 pt-3">
                <div className="flex justify-between items-baseline py-1">
                  <span className="text-sm text-white/70">Signing bonus, paid once</span>
                  <span className="text-sm font-bold text-[#A7C957]">{fc(signingBonus)}</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-sm font-bold text-white/90">First year only</span>
                  <span className="text-lg font-black text-white">{fc(shown.firstYearTotal)}</span>
                </div>
              </div>
            )}
          </div>

          {/* 50/30/20 */}
          <div className="bg-white rounded-2xl border border-gray-200 px-5 py-5">
            <div className="flex justify-between items-baseline mb-1">
              <div className="text-sm font-bold text-gray-900">Monthly take-home breakdown</div>
              <div className="text-xl font-extrabold text-[#386641]">{fc(calc.takeHomeMonthly)}/mo</div>
            </div>
            <p className="text-xs text-gray-500 mb-5">Starting with a 50/30/20 split. Adjust to match how you plan to live.</p>

            {/* Needs */}
            <div className="mb-4">
              <div className="flex justify-between items-baseline mb-1">
                <label htmlFor="offer-needs" className="text-sm font-bold text-gray-800"><span aria-hidden="true">🏠 </span>Needs ({needsPct}%)</label>
                <span className="text-sm font-bold text-gray-800">{fc(calc.takeHomeMonthly * needsPct / 100)}/mo</span>
              </div>
              <p className="text-xs text-gray-500 mb-2">Rent, utilities, groceries, transport, insurance, minimum debt payments.</p>
              <input id="offer-needs" type="range" min={10} max={70} step={5} value={needsPct}
                aria-valuetext={`${needsPct} percent, ${fc(calc.takeHomeMonthly * needsPct / 100)} a month`} onChange={e => {
                const newVal = Number(e.target.value);
                setNeedsPct(newVal);
                trackFieldChange('needs_pct', newVal);
              }}
                className="w-full accent-gray-700 cursor-pointer" />
            </div>

            {/* Wants */}
            <div className="mb-4">
              <div className="flex justify-between items-baseline mb-1">
                <label htmlFor="offer-wants" className="text-sm font-bold text-gray-800"><span aria-hidden="true">🛍️ </span>Wants ({wantsPct}%)</label>
                <span className="text-sm font-bold text-gray-800">{fc(calc.takeHomeMonthly * wantsPct / 100)}/mo</span>
              </div>
              <p className="text-xs text-gray-500 mb-2">Dining, subscriptions, travel, shopping, entertainment, hobbies.</p>
              <input id="offer-wants" type="range" min={5} max={60} step={5} value={wantsPct}
                aria-valuetext={`${wantsPct} percent, ${fc(calc.takeHomeMonthly * wantsPct / 100)} a month`} onChange={e => {
                const newVal = Number(e.target.value);
                setWantsPct(newVal);
                trackFieldChange('wants_pct', newVal);
              }}
                className="w-full accent-gray-700 cursor-pointer" />
            </div>

            {/* Savings */}
            <div className={`rounded-xl px-4 py-3 ${
              savingsPct >= 20 ? 'bg-green-50 border border-[#A7C957]'
              : savingsPct >= 10 ? 'bg-yellow-50 border border-yellow-300'
              : 'bg-red-50 border border-red-300'
            }`}>
              <div className="flex justify-between items-baseline mb-1">
                <span className={`text-sm font-bold ${savingsPct >= 20 ? 'text-[#386641]' : savingsPct >= 10 ? 'text-yellow-700' : 'text-red-700'}`}>
                  💰 Savings ({savingsPct}%)
                </span>
                <span className={`text-sm font-bold ${savingsPct >= 20 ? 'text-[#386641]' : savingsPct >= 10 ? 'text-yellow-700' : 'text-red-700'}`}>
                  {fc(calc.takeHomeMonthly * savingsPct / 100)}/mo
                </span>
              </div>
              <p className="text-xs text-gray-500">
                {savingsPct >= 20
                  ? 'Emergency fund, 401k beyond match, investments. Auto-calculated from remaining %.'
                  : savingsPct >= 10 ? 'A bit tight — most financial plans target at least 20% for wealth building.'
                  : 'Below 10% — consider reducing needs or wants to build meaningful savings.'}
              </p>
            </div>

            {/* Wealth building */}
            <div className="mt-4 bg-green-50 border border-[#A7C957] rounded-xl px-4 py-3">
              <div className="flex justify-between items-baseline mb-1">
                <span className="text-sm font-semibold text-[#386641]">Total monthly wealth building</span>
                <span className="text-base font-extrabold text-[#386641]">{fc(shown.monthlyWealth)}/mo</span>
              </div>
              <p className="text-xs text-gray-500">Savings + 401k match + equity → <strong className="text-gray-900">${(shown.nw40yr / 1_000_000).toFixed(1)}M in 40 years at 7%</strong></p>
            </div>
          </div>

          {/* ── The second offer ──────────────────────────────────────────────
              Sits after the single-offer result rather than replacing it. Most
              people have one offer, and the page told the other ones to run the
              calculator twice and write four numbers down — this is that, done
              for them. Costs a visitor with one offer a single line of copy. */}
          {offerB && comparison && sideA ? (
            /**
             * Wider than the tool on a wide screen. The tool is a 600px
             * column inside the page's max-w-4xl container (896px, 24px
             * padding each side = 848px of content). The comparison lays out
             * as two columns at `lg`, and two columns in 600px is two cramped
             * ones — so it takes the container's full width, centred by the
             * same arithmetic: (848 − 600) / 2 = 124px into each margin. If
             * the page container changes, this changes with it.
             */
            <div className="lg:-mx-[124px] lg:w-[848px]">
            <OfferCompare
              a={sideA}
              b={offerB}
              bLocation={bCity}
              bState={bState}
              comparison={comparison}
              onChangeB={patchB}
              onLocationB={(nextCity, nextState) => {
                if (nextState !== bState) { setBState(nextState); setBCity(''); }
                else { setBCity(nextCity); }
              }}
              onParsedB={(parsed) => {
                // Only what the letter actually spoke to. Everything absent
                // keeps the value seeded from the first offer, which is the
                // point of seeding it.
                patchB({
                  ...(parsed.baseSalaryAnnual ? { salary: Math.round(parsed.baseSalaryAnnual.value) } : {}),
                  ...(parsed.targetBonusPct ? { bonusPct: Math.round(parsed.targetBonusPct.value) } : {}),
                  ...(parsed.matchRatePct ? { matchRatePct: Math.round(parsed.matchRatePct.value) } : {}),
                  ...(parsed.matchUpToPct ? { matchUpToPct: Math.round(parsed.matchUpToPct.value) } : {}),
                });
              }}
              onClear={clearCompare}
              states={US_STATES}
              cities={bMetros.map(m => m.value)}
              loadingCities={bLoadingMetros}
              loadingTax={bTaxLoading}
            />
            </div>
          ) : (
            <button
              type="button"
              onClick={startCompare}
              className="w-full rounded-2xl border-2 border-dashed border-gray-300 bg-white px-5 py-5 text-center transition hover:border-[#386641] hover:bg-gray-50"
            >
              <span className="block text-[15px] font-bold text-gray-900">
                Comparing this against another offer?
              </span>
              <span className="mt-1 block text-[13.5px] leading-relaxed text-gray-500">
                Add the second one and see both priced side by side — including what each leaves after rent,
                which is where they usually swap places.
              </span>
            </button>
          )}

          {/* Which ask moves the number. Between the result and the CTA
              because that is where the visitor actually is — they know what
              the offer is worth, and the next thing they do is accept,
              counter or walk. */}
          <OfferLevers levers={levers} fromLetter={letterUploaded} />

          {/* CTA */}
          <div className="bg-white rounded-2xl border-2 border-gray-200 px-6 py-6">
            {/* Lead with the match — it's the single most concrete, most
                time-sensitive number in the whole analysis, and it was
                previously buried in the breakdown while the CTA showed a
                feature list. Falls back to total-package uplift when the
                offer has no match. */}
            {shown.annual401kMatch > 0 ? (
              <div className="mb-5 rounded-xl border border-[#A7C957] bg-green-50 px-4 py-4 text-center">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#386641] mb-1">
                  Your first move
                </p>
                <p className="text-2xl font-extrabold text-gray-900 leading-tight">
                  Capture the full {fc(shown.annual401kMatch)}/yr match
                </p>
                <p className="text-xs text-gray-500 mt-1.5">
                  You only get it if you contribute at least {shownInputs.matchUpToPct}%. Most plans let you change this
                  any time — but it doesn&apos;t backdate.
                </p>
              </div>
            ) : (
              <div className="mb-5 rounded-xl border border-[#A7C957] bg-green-50 px-4 py-4 text-center">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#386641] mb-1">
                  Your first move
                </p>
                <p className="text-2xl font-extrabold text-gray-900 leading-tight">
                  Put {fc(shown.monthlyWealth)}/mo to work
                </p>
                <p className="text-xs text-gray-500 mt-1.5">
                  That&apos;s what this offer leaves you to build with. Where it goes first is the decision
                  that compounds.
                </p>
              </div>
            )}

            {/* The three "where should we start?" options all led to the same
                onboarding, so they promised a branch that doesn't exist — and
                asked the user to choose before knowing what they were choosing
                between. Replaced with one action plus what's actually waiting
                on the other side. `intent` is no longer sent; the app link
                already guarded for its absence, and the question is better
                asked in onboarding where it can change something. */}
            {/* NAMES WHAT THEY WANT NOW, NOT THE MATCH.
                This read "Capture this match", which is the right noun and the
                wrong moment: capturing a match happens after you accept the job
                and enrol in a plan you do not have yet — weeks or months out —
                while the decision in front of this reader is days old. It also
                asked for a bank connection in order to act on a salary they may
                not have agreed to.

                The plan is the thing they want today, it is true whether or not
                the offer carries a match, and it is what the tile underneath
                already promises: "a savings, debt and retirement plan built on
                this salary". One label for both branches, so the branching added
                with the previous wording collapses. */}
            <Button onClick={() => handleSignUp('button')}
              className="w-full rounded-xl bg-[#386641] py-4 text-base font-bold text-white transition-all hover:bg-[#2d5a26]">
              Build my plan on this salary →
            </Button>

            {/* The whole tile is the target, not just the button above it —
                it already shows what you get, so clicking it to get it is the
                natural gesture. A real button element so it stays keyboard-
                reachable, with a hover lift so it reads as clickable. */}
            <button
              type="button"
              onClick={() => handleSignUp('preview_tile')}
              aria-label="Create your free account and build your plan on this salary"
              className="group mt-5 block w-full rounded-xl border border-gray-200 bg-gray-50 p-4 text-left transition hover:-translate-y-[2px] hover:border-[#386641] hover:bg-white hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#386641]"
            >
              <p className="mb-3 text-center text-[10px] font-semibold uppercase tracking-widest text-gray-500">
                What&apos;s waiting in the app
              </p>
              <Image
                src="/images/product/weekly-focus.jpg"
                alt="WeLeap showing this week's focus: capture your full 401(k) match"
                width={1400}
                height={529}
                loading="lazy"
                sizes="(max-width: 768px) 100vw, 640px"
                className="mb-3 block h-auto w-full rounded-lg border border-gray-200"
              />
              <div className="space-y-1.5">
                {[
                  'Your match, tracked until you actually capture it',
                  'A savings, debt and retirement plan built on this salary',
                  // Was "Add a second offer any time and compare side by
                  // side", which this tool now does for free, directly above
                  // this tile. Selling it as an app benefit here would be
                  // asking someone to sign up for what they just used.
                  'Every raise and job change repriced, without starting over',
                ].map(item => (
                  <div key={item} className="flex items-start gap-2 text-xs text-gray-600">
                    <span className="mt-[3px] shrink-0 text-[#386641]">✓</span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-center text-xs font-bold text-[#386641] group-hover:underline">
                Get all of this free →
              </p>
            </button>

            <p className="text-center text-xs text-gray-500 mt-4">Free · No credit card · ~2 minutes</p>
          </div>

          {/* Tool feedback, BELOW the CTA.
              It used to sit between the result and the CTA, on the theory that it
              would be seen before a reader scrolled past. What that actually did
              was put a question with three buttons directly above the one button
              the page exists to get pressed — so the first interactive thing after
              the answer was not the action, and the CTA had to win attention back
              from a survey we had put in its way. Feedback is worth having and it
              is not worth that.

              Still inside the results block, so it only appears once there is
              something to have an opinion about, and still gated on
              `feedbackRevealed` so it waits for real engagement rather than
              greeting a first render.

              NOTE the axis differs from every other tool. Elsewhere yes/not_sure/no
              is a sentiment ("this makes sense" → "not for me"); here it is a
              direction (higher → lower), and "lower than I thought" is a real
              answer rather than a complaint. `scale` marks that so these responses
              are not pooled into a blended sentiment rate by mistake. */}
          {feedbackRevealed && (
          <ToolFeedbackQuestionnaire
            page={page}
            tool="offer"
            eventName="offer_tool_feedback_submitted"
            question="Is this total higher or lower than you thought your offer was worth?"
            buttonLabels={{
              yes: 'Higher than I thought',
              not_sure: 'About what I expected',
              no: 'Lower than I thought',
            }}
            feedbackResponseMessages={{
              yes: "That gap is the point — your plan starts from the real number.",
              not_sure: "Good — you already know what you're working with.",
              no: "Worth knowing before you sign. Your plan works from the real number.",
            }}
            extraTrackParams={{ scale: 'expectation' }}
            onFeedbackSubmitted={() => {}}
          />
          )}
        </div>
      )}
      </>)}

      <p className="text-center text-xs text-subtle mt-2">
        Calculations are estimates. WeLeap does not store offer data until you create an account.
      </p>
    </div>
  );
}
