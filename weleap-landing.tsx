"use client"

import React, { useEffect, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { EarlyAccessDialog } from "./components/early-access-dialog"
import { PageShell, Section, Container, SiteFooter } from "@/components/layout"
import { cn } from "@/lib/utils"
import { PRESENT_DAY_TOOLS, TOOL_COUNT_WORD } from "@/lib/tools"
import { ToolCard } from "@/components/ToolCard"
import { CategoryComparison } from "@/components/CategoryComparison"
import { HOME_FAQS } from "@/lib/home-faqs"
import { AppDownloadCta } from "@/components/AppDownloadCta"
import { RibbitChat } from "@/components/RibbitChat"

/* ============================================================================
   Shared bits
   ========================================================================== */

const NUM = "tabular-nums tracking-[-0.02em]"

/**
 * The label on every button that sends someone to the product.
 *
 * A constant rather than three literals, because three literals is what the
 * page had: "Unlock the rest of my plan" under the hero result and "Get your
 * first Leap" in the closing — one offer, two sentences, and a person switch
 * ("my" vs "your") on top. Every rewording of the same offer makes the reader
 * re-decide whether it IS the same offer.
 *
 * Why this wording and not the sitewide AppCta default ("Get my first Leap"):
 * the hero result card is headed "Your first move", so a button beneath it
 * offering to get you your first Leap contradicts what you are looking at.
 * And the hero's own "Unlock the rest of my plan" fails the opposite way in
 * the closing — someone who scrolled past the calculator has no "rest" to
 * unlock, the same defect that killed the "Why the rest is locked" eyebrow.
 *
 * "Get my full plan" is the only phrasing that is true in both places: it is
 * first-person, it names what you get rather than what you do, and it stands
 * on its own for a reader who never typed a salary.
 */
const APP_CTA_LABEL = "Get my full plan \u2192"

/** Short form for the big projections. Used by the counter. */
const compact = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`)

function Eyebrow({ children, tone = "dark" }: { children: React.ReactNode; tone?: "dark" | "light" }) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em]",
        tone === "dark" ? "text-brand-700" : "text-lime",
      )}
    >
      {children}
    </div>
  )
}

function SectionHead({
  eyebrow,
  title,
  sub,
  className,
}: {
  eyebrow: string
  title: React.ReactNode
  sub?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("mx-auto max-w-3xl text-center", className)}>
      <Eyebrow>{eyebrow}</Eyebrow>
      {/* 700, not 800. The h1 dropped to 600 to gain its scale, and an 800
          section heading underneath it inverted the weight ladder: on a phone,
          where the h1 shrinks to 41.6px and this only to 32px, the second
          heading on the page read as heavier than the first. Hierarchy is the
          ratio between levels, not the absolute weight of any one of them. */}
      <h2 className="mt-3.5 text-balance text-[clamp(2rem,3.6vw,3rem)] font-bold leading-[1.08] tracking-[-0.03em] text-ink">
        {title}
      </h2>
      {sub ? <p className="mt-4 text-lg leading-relaxed text-subtle">{sub}</p> : null}
    </div>
  )
}

/* ============================================================================
   Hero — Ribbit, in the page
   ========================================================================== */

/**
 * The hero is the chat (Nov 29 2026).
 *
 * It was a one-question salary calculator (the 401(k) match on a typed
 * salary), and in the 30 days to Nov 29 4 of 213 home visitors used it (2%).
 * The bet stays the same, that people answer a question before they read a
 * page, but the question is now the visitor's own. Four starters in order of
 * life (the offer, the rent, the first paycheck, the plan), each a full flow
 * with the tool pages' math, and a box for anything else. The chat is
 * components/RibbitChat with surface="home": its own stored thread, never in
 * the rent test, chat_surface: 'home' on its events.
 *
 * The h1 stays, for the page's search signal and because the promise still
 * comes first. Read it against the 2%: Nov 30 to Dec 14, 8 of about 80 home
 * visitors used the chat (about 10%). Home traffic is too low for an A/B.
 *
 * Dec 14, from the conversion audit (3, 4.1): the eyebrow and the line under
 * the h1 now say what WeLeap IS before anything else, in the order a visitor
 * needs the names: WeLeap the app, Ribbit the assistant in it, and "Leap" only
 * further down, after examples. "AI financial sidekick" said what the product
 * is like, not what it is, and the old line ("Not a budget. Not a
 * dashboard.") said what it isn't.
 */
function Hero() {
  return (
    <Section variant="canvas" isHero className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-[8%] -top-32 h-[620px] w-[620px] rounded-full"
        style={{ background: "radial-gradient(circle at 35% 35%, rgba(167,201,87,.20), transparent 68%)" }}
      />
      {/* One column on a phone, with the chat right under the promise so its
          options are above the fold; two on a laptop, the chat on the right
          spanning both rows of copy. */}
      <Container maxWidth="wide">
        <div className="relative grid gap-y-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,600px)] lg:items-center lg:gap-x-16 lg:gap-y-0">
          <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
            {/* A laptop only: on a phone its line is worth more to the chat's
                options, which should clear the cookie notice above the fold. */}
            <div className="hidden lg:block">
              <Eyebrow>A personal finance app</Eyebrow>
            </div>
            {/* Big and light, not small and heavy: display type earns emphasis
                from scale, and at weight 800 it reads as shouting. Smaller than
                the centered hero's 84px, because it now shares the row. */}
            <h1 className="text-balance text-[clamp(2.75rem,5.4vw,4.75rem)] lg:mt-4 font-semibold leading-[1.04] tracking-[-0.035em] text-ink">
              Your money&rsquo;s next move.
            </h1>
            {/* Category, then Ribbit, then the differentiator: one move at a
                time, ranked across accounts that don't talk to each other.
                Three lines on a phone, like the line it replaced, so three of
                the chat's four starters stay above the fold. The chat's own
                starters and the line below say what it looks at. */}
            <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-subtle">
              WeLeap is a personal finance app. Its AI assistant, Ribbit, reads your whole money
              picture and names your next move.
            </p>
          </div>

          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <RibbitChat initialFlow={null} entry="picker" surface="home" />
            <p className="mt-3 text-[12.5px] leading-relaxed text-subtle">
              General answers from your numbers, not personal financial advice.
            </p>
          </div>

          <div className="lg:col-start-1 lg:row-start-2 lg:self-start lg:pt-4">
            {/* WHO IT IS FOR, in the hero. A condition rather than an age or an
                income, both of which would exclude readers this is built for.
                It names the chat's four starters (the audit's 4.1: rent, an
                offer, a first paycheck, money left over), so people with a
                more urgent question than "where does the next dollar go"
                see themselves in it. */}
            <p className="max-w-[46ch] text-[15px] leading-relaxed text-subtle">
              For anyone with a paycheck and a money question: rent, a job offer, a first 401(k),
              or what to do with what&rsquo;s left.
            </p>
            <p className="mt-5 flex items-center gap-2.5 text-[14px] text-subtle">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0 text-brand-700" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              Real take-home math for your state. Free, no login.
            </p>
            {/* Downloading the app is the primary goal. Device-aware: tappable
                badges on mobile, badges + QR on desktop (where a store link is a
                dead end). */}
            <AppDownloadCta className="mt-8 flex flex-col items-start" />
          </div>
        </div>
      </Container>
    </Section>
  )
}

/* ============================================================================
   Problem
   ========================================================================== */

// First-party data from our own survey. Keep the citation next to the numbers
// — unsourced stats on a finance site are a credibility liability, and a
// self-run survey invites more scrutiny than a third-party one, not less.
const STATS = [
  { n: "73%", t: "don’t have a clear, complete view of their finances in one place" },
  { n: "1 in 5", t: "feel very confident about basic financial concepts" },
  { n: "44%", t: "rarely or never use financial tools to manage their money" },
]

function Problem() {
  return (
    <Section variant="canvas">
      <Container maxWidth="wide">
        {/* Written to read correctly whether or not the hero has been used.
            That constraint is the whole difficulty here, and two earlier
            versions failed it in opposite directions.

            "The real problem" worked when the hero POSED a problem — "you're
            not behind, you just don't have a next move" — and this section
            named it. Once the hero started ANSWERING that question, arriving
            at "the real problem" afterwards made the page argue backwards.

            "Why the rest is locked" fixed the direction and broke something
            else: it pointed at the three greyed-out rows in the hero's result,
            which only exist once someone has typed a salary. The hero is
            opt-in, so for most people scrolling past it referred to nothing on
            screen — and the sub-line asserted "we ranked your first move",
            which for those readers had not happened.

            "What one number can't tell us" then failed a plainer test: which
            number? A reader had to work out that it meant the salary the hero
            asks for. An eyebrow is read in about a quarter of a second and
            cannot carry a reference the reader has to decode.

            So it stopped trying to make the argument. The title is strong and
            self-contained, the sub-line names the salary explicitly, and the
            eyebrow now does the one job an eyebrow can do: say where in the
            argument you are. */}
        {/* Dec 14 (audit 4.3): "Your money isn't lazy. It's just unassigned"
            assumed people think of their money as unassigned; most already
            have it going to rent, bills and debt. Their question is whether
            those choices are right, in their own words, so the title is one of
            the questions people type to Ribbit. */}
        <SectionHead
          eyebrow="The hard part"
          title={
            <>
              &ldquo;Am I saving enough?&rdquo;
              <br />
              It depends on everything else.
            </>
          }
          sub="Your rent, your debt, your 401(k) match and what you spend all change the answer. Almost nobody has a single place that sees all of it at once."
        />

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {STATS.map((s) => (
            <div key={s.n} className="rounded-card border border-brand-100 bg-brand-50 p-7">
              <div className={cn("text-[44px] font-extrabold leading-none text-brand-700", NUM)}>{s.n}</div>
              <p className="mt-3 text-[16px] leading-snug text-ink-soft">{s.t}</p>
            </div>
          ))}
        </div>

        <p className="mt-5 text-center text-[12.5px] leading-relaxed text-subtle">
          Source: WeLeap Financial Needs Survey, 232 respondents, July 2025.
        </p>
      </Container>
    </Section>
  )
}

/* ============================================================================
   Research quotes — from the moderated sessions
   ========================================================================== */

// Each carries the session timestamp it was pulled from so it can be checked
// against the scorecards in weleap-advisor/docs/user-research.
//   K.D. = C2 (screened ICP Builder) · H.C. = C1 (screened ICP Builder)
//   J.C. = P3 (near-ICP) · K.M. = N3 (new-UI arm)
//   N.B. = N4 (new-UI arm, screened Builder 3/3 — best ICP fit recruited)
//
// One card per person. N.B. had a second strong line ("…there are better ways
// to save", 00:31:20) that is deliberately unused: running both would repeat
// the same-person problem the K.D. pair created.
//
// These no longer claim to be "verbatim" on the page. The research kit holds
// scorecards and synthesis only — there are no raw transcripts in it — so the
// claim isn't backed by anything we can check. The scorecards are themselves
// derived from auto-generated transcripts that garbled "WeLeap" as "wheelie
// pool" and "Ribbit" as "rivet", so they carry drift of their own. Restore the
// word only after checking these four against the recordings.
//
// Only one K.D. quote runs. Two of the four cards used to be the same person,
// which read as a thinner sample than we actually have.
//
// All three were checked against the timestamped quote blocks in their own
// scorecards (not the synthesis workbook, which paraphrases). Where material
// is dropped mid-quote the ellipsis is kept, so the cut is visible.
//
// Rights: every participant signed the Home From College contractor
// agreement, which assigns their session content to us as a Deliverable and
// grants name/likeness use on a "perpetual, irrevocable" basis for advertising
// (§5). Full names are therefore permitted — initials are our own choice, not
// a legal limit, so this can be loosened later without re-papering anything.
//
// The sessions were paid, which is a material connection under the FTC
// endorsement guides. The disclosure under the grid is required and should not
// be removed. The amount is left unstated because the gig posting ($60) and
// the signed agreement ($25) disagree.
const VOICES = [
  {
    q: "A lot of times I know I should be doing more, but I don’t know exactly what.",
    who: "K.D.",
    ctx: "Post-grad, already investing",
    ref: "00:45:15",
  },
  {
    q: "Everyone I hear is just like “max out your account.” Okay, but what does that even look like? … it was like a coach almost.",
    who: "H.C.",
    ctx: "Post-grad, working full-time",
    ref: "00:47:48",
  },
  {
    q: "It meets you where you are and explains where you could be if you put some steps in place…",
    who: "J.C.",
    ctx: "Final-year student, saves half her paycheck",
    ref: "00:54:07",
  },
  {
    q: "My thoughts were always I just put things in savings and then I didn’t know what to do with it after that…",
    who: "K.M.",
    ctx: "Job searching",
    ref: "00:59:14",
  },
  {
    // Starts at the framing clause, which is the part that has to survive. Cut
    // any later — at "this is how much money I'm making" — and it reads as her
    // own plea, when in context she is completing "it's an easy way to say…",
    // i.e. describing what the product does for her. Her scene-setting first
    // sentence is dropped; like K.D.'s, this begins at a sentence boundary, so
    // it takes no leading ellipsis.
    q: "It’s just an easy way to say: this is how much money I’m making, I don’t know what to do with it, just help me figure out what to do with it.",
    who: "N.B.",
    ctx: "Final-year student, working full-time",
    ref: "00:33:13",
  },
]

function Voices() {
  return (
    <Section variant="canvas" className="pt-0">
      <Container maxWidth="wide">
        <SectionHead
          eyebrow="From our product research"
          title="What young professionals told us when they saw it."
        />
        <div className="mt-12 flex flex-wrap justify-center gap-5">
          {VOICES.map((v) => (
            <figure
              key={v.q}
              className="flex basis-full flex-col rounded-card border border-hairline bg-white p-6 shadow-card sm:basis-[calc(50%-10px)] lg:basis-[calc(33.333%-13.34px)]"
            >
              <div className="mb-1.5 text-[40px] font-extrabold leading-none text-brand-100">“</div>
              <blockquote className="flex-1 text-[16.5px] font-semibold leading-snug text-ink">{v.q}</blockquote>
              <figcaption className="mt-4 border-t border-hairline pt-3.5">
                <div className="text-[14px] font-bold text-brand-700">{v.who}</div>
                <div className="text-[13px] text-subtle">{v.ctx}</div>
              </figcaption>
            </figure>
          ))}
        </div>

        <p className="mt-8 text-center text-[12.5px] leading-relaxed text-subtle">
          Research feedback from moderated product research sessions, not customer reviews. Names withheld for privacy.
        </p>
      </Container>
    </Section>
  )
}

/* ============================================================================
   How it works — real product UI, alternating rows
   ========================================================================== */

const STEPS = [
  {
    n: "01",
    t: "Connect your accounts",
    d: "Two minutes, read-only, bank-level security through Plaid. We never touch your money.",
    shot: "/images/product/setup-checklist.png",
    w: 1720,
    h: 680,
    alt: "WeLeap setup checklist: plan created, connect a bank, add your 401(k) and HSA",
  },
  {
    n: "02",
    // Not "your Leap" yet: the word is introduced under the examples below
    // (audit 3, 8), after the visitor has seen what one is.
    t: "Ribbit finds your next move",
    d: "He reads your whole picture: cash, debt, 401(k) and goals. Then he ranks every option to find the one that does the most.",
    shot: "/images/product/weekly-focus.jpg",
    w: 1400,
    h: 529,
    alt: "This week’s focus in WeLeap: capture your full 401(k) match, worth $750 a month",
  },
  {
    n: "03",
    // Was "You approve it … Nothing happens without you", which reads as if
    // WeLeap moves money once you approve. It can't: access is read-only.
    // Confirming updates your plan in WeLeap; the move itself happens at the bank.
    t: "You make the move",
    d: "See the move, the dollar impact, and exactly what changes in your plan. Confirm it to update your plan, then make the move at your bank or in your 401(k). WeLeap can't move money for you.",
    shot: "/images/product/confirm-goal.png",
    w: 1400,
    h: 1240,
    alt: "Ribbit proposes a new savings goal with a before-and-after contribution table and a confirm button",
  },
]

function How() {
  return (
    <Section variant="white" id="how-it-works" className="border-y border-hairline scroll-mt-24">
      <Container maxWidth="wide">
        <SectionHead eyebrow="How it works" title="Three steps. Then one decision a week." />

        {/* Alternating rows, not a 3-up grid: real product UI is illegible at
            card width, and these shots are the strongest proof on the page. */}
        <div className="mt-16 flex flex-col gap-16 md:gap-20">
          {STEPS.map((s, i) => (
            <div key={s.n} className="grid items-center gap-8 md:gap-14 lg:grid-cols-2">
              <div className={i % 2 === 1 ? "lg:order-2" : ""}>
                <div className="mb-4 flex items-center gap-3">
                  <span
                    className={cn(
                      "flex h-[34px] w-[34px] items-center justify-center rounded-full border border-brand-100 bg-brand-50 text-[13px] font-extrabold text-brand-700",
                      NUM,
                    )}
                  >
                    {s.n}
                  </span>
                  <span className="h-px flex-1 bg-hairline" />
                </div>
                <h3 className="mb-3 text-[clamp(1.4rem,2.2vw,1.9rem)] font-extrabold leading-tight tracking-[-0.025em] text-ink">
                  {s.t}
                </h3>
                <p className="max-w-[460px] text-[17px] leading-relaxed text-subtle">{s.d}</p>
              </div>

              <div className={i % 2 === 1 ? "lg:order-1" : ""}>
                <Image
                  src={s.shot}
                  alt={s.alt}
                  width={s.w}
                  height={s.h}
                  loading="lazy"
                  sizes="(max-width: 1024px) 100vw, 600px"
                  className="block h-auto w-full rounded-[20px] border border-hairline bg-canvas shadow-card"
                />
              </div>
            </div>
          ))}
        </div>
        {/* THE CATEGORY COMPARISON, directly under the three steps.
            It was written for /tools and sat three quarters of the way down a
            page most homepage visitors never open — so the sharpest
            competitive argument on the site was working in a minority of
            sessions. An external review found two of three simulated visitors
            reaching the point of asking "why this rather than what I already
            use", with the answer on a page they had not opened.

            After the steps rather than before them on purpose: "how is this
            different" is a question someone asks once they understand what the
            thing does, and answering it earlier is answering it to nobody.
            Same component and same array as /tools, so the two cannot drift. */}
        <div className="mt-20 md:mt-24">
          <h3 className="mb-2 text-[clamp(1.3rem,2vw,1.7rem)] font-extrabold tracking-[-0.025em] text-ink">
            How this differs from what you are probably using
          </h3>
          <p className="mb-6 max-w-[62ch] text-[16px] leading-relaxed text-subtle">
            Budgeting apps and robo-advisers both do something well. Neither does this.
          </p>
          <CategoryComparison />
        </div>

      </Container>
    </Section>
  )
}

/* ============================================================================
   Leap examples
   ========================================================================== */

/**
 * Worked examples, on one consistent salary.
 *
 * THE MATCH CARD USED TO READ +$9,000. That is the employee and employer
 * contributions summed, which is the same overstatement the money plan was
 * corrected for: half of it is the reader’s own take-home moved into a 401(k),
 * not money the employer adds. It also silently implied a $150,000 salary,
 * since 3 points from each side is 6% of pay — well above the people this is
 * built for, on the card meant to show them themselves.
 *
 * Now the employer half only, on $80,000: 3 points of employer match is
 * $2,400. Smaller number, and the only one that is actually free.
 */
const LEAPS = [
  { tag: "Free money", tone: "text-teal-800 bg-cat-savings/10", t: "Capture your 401(k) match", d: "You’re at 3%, they match to 6%. On $80k that’s $2,400 a year your employer adds.", impact: "+$2,400", unit: "/year from them" },
  { tag: "Idle cash", tone: "text-blue-800 bg-cat-wants/10", t: "Move $4,200 to a HYSA", d: "It’s earning 0.01% in checking today.", impact: "+$183", unit: "/year" },
  { tag: "Debt first", tone: "text-orange-800 bg-cat-needs/10", t: "Hit the 22% APR card before investing", d: "No portfolio reliably beats 22%.", impact: "$1,240", unit: "saved" },
  { tag: "Long game", tone: "text-brand-700 bg-brand-700/10", t: "Open a Roth IRA at $200/mo", d: "Tax-free growth, and you’re early.", impact: "+$61k", unit: "by 60" },
]

function Leaps() {
  return (
    <Section variant="canvas" id="leaps" className="scroll-mt-24">
      <Container maxWidth="wide">
        {/* Dec 14 (audit 8): plain words first, examples, then the name. The
            eyebrow used to be "What a Leap looks like", which asked the reader
            to know the word before seeing one. */}
        <SectionHead
          eyebrow="What Ribbit recommends"
          title="Not advice. A specific move, with a number on it."
          sub="Ribbit compares your options and names the move worth the most right now: what to do, what it’s worth, and why it came first."
        />

        <div className="mt-14 grid gap-5 md:grid-cols-2">
          {LEAPS.map((l) => (
            <div
              key={l.t}
              className="rounded-card border border-hairline bg-white p-6 shadow-card transition hover:-translate-y-[3px] hover:border-lime hover:shadow-lift"
            >
              <div className="mb-2.5 flex items-start justify-between gap-3">
                <span className={cn("whitespace-nowrap rounded-full px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.1em]", l.tone)}>
                  {l.tag}
                </span>
                <div className="-mt-1 shrink-0 text-right">
                  <div className={cn("text-[22px] font-extrabold leading-tight text-brand-700", NUM)}>{l.impact}</div>
                  <div className="text-[11.5px] font-semibold text-subtle">{l.unit}</div>
                </div>
              </div>
              <h3 className="mb-1.5 text-[18.5px] font-extrabold leading-snug tracking-[-0.018em] text-ink">{l.t}</h3>
              <p className="text-[14.5px] leading-relaxed text-subtle">{l.d}</p>
            </div>
          ))}
        </div>

        <p className="mt-8 text-center text-[15px] leading-relaxed text-subtle">
          We call each of these a <span className="font-semibold text-ink">Leap</span>.
        </p>
      </Container>
    </Section>
  )
}

/* ============================================================================
   Net worth reveal — ported from the app's onboarding
   ========================================================================== */

const NW = { start: 10000, monthly: 500, rate: 0.07, idleRate: 0.004, years: 40 }

function buildSeries(rate: number) {
  const annual = NW.monthly * 12
  const out: number[] = []
  for (let y = 0; y <= NW.years; y++) {
    const g = Math.pow(1 + rate, y)
    out.push(NW.start * g + annual * ((g - 1) / rate))
  }
  return out
}

const money = (n: number) => `$${Math.round(Math.max(0, n)).toLocaleString("en-US")}`

function NetWorthReveal() {
  const series = React.useMemo(() => buildSeries(NW.rate), [])
  const idle = React.useMemo(() => buildSeries(NW.idleRate), [])

  const final = series[series.length - 1]
  const contributed = NW.start + NW.monthly * 12 * NW.years
  const compounded = final - contributed

  const W = 700, H = 280, PADL = 8, PADR = 8, PADT = 30, PADB = 26
  const n = series.length
  const max = Math.max(...series)
  const xAt = (idx: number) => PADL + (idx / (n - 1)) * (W - PADL - PADR)
  const yAt = (v: number) => H - PADB - (v / max) * (H - PADT - PADB)

  const lineD = series.map((v, idx) => `${idx ? "L" : "M"}${xAt(idx).toFixed(1)} ${yAt(v).toFixed(1)}`).join(" ")
  const areaD = `${lineD} L${xAt(n - 1).toFixed(1)} ${H - PADB} L${PADL} ${H - PADB} Z`
  const idleD = idle.map((v, idx) => `${idx ? "L" : "M"}${xAt(idx).toFixed(1)} ${yAt(v).toFixed(1)}`).join(" ")

  const crossIdx = (t: number) => series.findIndex((v) => v >= t)
  const i100k = crossIdx(1e5)
  const i1m = crossIdx(1e6)
  const pills = [
    i100k > 0 && { i: i100k, label: "First $100K", sub: `${i100k} years in`, big: false },
    i1m > 0 && { i: i1m, label: "Millionaire", sub: `${i1m} years in`, big: true },
    { i: n - 1, label: compact(final), sub: `${NW.years} years`, big: true },
  ].filter(Boolean) as { i: number; label: string; sub: string; big: boolean }[]

  const clipRef = useRef<SVGRectElement>(null)
  const tipRef = useRef<SVGCircleElement>(null)
  const counterRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<HTMLDivElement>(null)
  // Renders finished by default: if the animation never runs, the figure is
  // still correct rather than stranded at $0.
  const [done, setDone] = useState(true)
  const [shownPills, setShownPills] = useState(pills.length)

  useEffect(() => {
    const el = chartRef.current
    if (!el) return
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return

    const inView = () => {
      const r = el.getBoundingClientRect()
      return r.top < window.innerHeight * 0.8 && r.bottom > 0
    }
    if (inView()) return // already on screen — don't yank it back to zero

    const DUR = 3200
    let raf = 0, safety = 0, started = false

    const finish = () => {
      if (raf) cancelAnimationFrame(raf)
      clipRef.current?.setAttribute("width", String(xAt(n - 1)))
      if (tipRef.current) tipRef.current.style.opacity = "0"
      if (counterRef.current) counterRef.current.textContent = compact(final)
      setShownPills(pills.length)
      setDone(true)
    }

    const rewind = () => {
      setDone(false)
      setShownPills(0)
      clipRef.current?.setAttribute("width", "0")
      if (counterRef.current) counterRef.current.textContent = money(0)
    }

    const play = () => {
      if (started) return
      started = true
      if (tipRef.current) tipRef.current.style.opacity = "1"
      const t0 = performance.now()
      const frame = (now: number) => {
        const t = Math.min((now - t0) / DUR, 1)
        const e = 1 - Math.pow(1 - t, 3)
        const idx = Math.round(e * (n - 1))
        clipRef.current?.setAttribute("width", String(xAt(idx)))
        if (counterRef.current) counterRef.current.textContent = money(series[idx])
        if (tipRef.current) {
          tipRef.current.setAttribute("cx", String(xAt(idx)))
          tipRef.current.setAttribute("cy", String(yAt(series[idx])))
        }
        setShownPills(pills.filter((p) => idx >= p.i).length)
        if (t < 1) raf = requestAnimationFrame(frame)
        else finish()
      }
      raf = requestAnimationFrame(frame)
      safety = window.setTimeout(finish, DUR + 900) // rAF throttled? still finish
    }

    rewind()

    // Two triggers, both guarded by `started`. No blind timer — that would play
    // the animation while the visitor is still at the top of the page.
    const onScroll = () => {
      if (inView()) play()
    }
    let io: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver((es) => es[0].isIntersecting && play(), { rootMargin: "0px 0px -20% 0px" })
      io.observe(el)
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)

    return () => {
      io?.disconnect()
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
      if (raf) cancelAnimationFrame(raf)
      clearTimeout(safety)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Section variant="canvas">
      <Container maxWidth="wide">
        <div className="rounded-card border border-hairline bg-white p-8 shadow-card md:p-11">
          <div className="text-center">
            <Eyebrow>The compounding part</Eyebrow>
            <h2 className="mb-6 mt-3.5 text-balance text-[clamp(1.9rem,3.2vw,2.6rem)] font-extrabold leading-tight tracking-[-0.03em] text-ink">
              Here’s where this actually goes.
            </h2>
            <div ref={counterRef} className={cn("text-[clamp(2.8rem,6vw,4.2rem)] font-extrabold leading-none text-brand-700", NUM)}>
              {compact(final)}
            </div>
            {/* Dec 14 (audit 9): the assumptions were only in the 11.5px note
                under the chart. The line under the number now says them. */}
            <p className="mt-3 text-[15px] text-subtle">
              In {NW.years} years: ${NW.start.toLocaleString()} to start, then ${NW.monthly} a month at{" "}
              {(NW.rate * 100).toFixed(0)}% a year
            </p>
          </div>

          <div ref={chartRef} className="relative mt-8 w-full">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[280px] w-full overflow-visible">
              <defs>
                <linearGradient id="nwFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#a7c957" stopOpacity="0.5" />
                  <stop offset="1" stopColor="#a7c957" stopOpacity="0" />
                </linearGradient>
                <clipPath id="nwClip">
                  <rect ref={clipRef} x="0" y="-40" width={xAt(n - 1)} height={H + 80} />
                </clipPath>
              </defs>

              <line x1={PADL} y1={H - PADB} x2={W - PADR} y2={H - PADB} stroke="#e7e5dd" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              <path
                d={idleD}
                fill="none"
                stroke="#8A9A8E"
                strokeWidth="2"
                strokeDasharray="6 6"
                vectorEffect="non-scaling-stroke"
                className="transition-opacity duration-500"
                style={{ opacity: done ? 1 : 0 }}
              />
              <g clipPath="url(#nwClip)">
                <path d={areaD} fill="url(#nwFill)" />
                <path d={lineD} fill="none" stroke="#2d6a4f" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </g>
              <circle ref={tipRef} r="5" cx={xAt(n - 1)} cy={yAt(final)} fill="#205038" style={{ opacity: 0 }} />
            </svg>

            {pills.map((p, pi) => {
              const on = pi < shownPills
              const px = xAt(p.i) / W
              const ax = px >= 0.85 ? "-100%" : px <= 0.08 ? "0%" : "-50%"
              return (
                <div
                  key={p.label}
                  className={cn(
                    "pointer-events-none absolute whitespace-nowrap rounded-full font-bold text-white transition-all duration-300",
                    p.big ? "bg-brand-700 px-[15px] py-2 text-[13px] shadow-lift" : "bg-brand-800 px-[13px] py-[7px] text-xs",
                  )}
                  style={{
                    left: `${px * 100}%`,
                    top: `${(yAt(series[p.i]) / H) * 100}%`,
                    transform: `translate(${ax}, ${on ? "-150%" : "-130%"})`,
                    opacity: on ? 1 : 0,
                  }}
                >
                  {p.label}
                  <span className="hidden font-semibold opacity-70 sm:inline">
                    {" · "}
                    {p.sub}
                  </span>
                </div>
              )
            })}

            <div
              className="absolute bottom-8 right-0 text-xs font-semibold text-[#8A9A8E] transition-opacity duration-500"
              style={{ opacity: done ? 1 : 0 }}
            >
              parked in checking · {compact(idle[idle.length - 1])}
            </div>

            <div className="mt-2 flex justify-between text-xs font-semibold text-subtle">
              <span>Now</span>
              <span>10 yrs</span>
              <span>20 yrs</span>
              <span>30 yrs</span>
              <span>40 yrs</span>
            </div>
          </div>

          <div
            className="mt-9 flex items-center justify-center gap-4 rounded-[20px] border border-brand-100 bg-brand-50 px-6 py-5 transition-opacity duration-500"
            style={{ opacity: done ? 1 : 0 }}
          >
            <Image
              src="/images/ribbit.png"
              alt=""
              width={44}
              height={44}
              className="h-11 w-11 shrink-0 object-contain"
            />
            <div>
              <p className="text-[17.5px] font-bold leading-snug text-ink">
                You put in <span className="text-brand-700">{compact(contributed)}</span>. Compounding does the other{" "}
                <span className="text-brand-700">{compact(compounded)}</span>.
              </p>
              <p className="mt-1 text-sm text-subtle">That gap is the plan. Protecting it is Ribbit’s whole job.</p>
            </div>
          </div>

          <p className="mt-4 text-center text-[11.5px] leading-relaxed text-subtle">
            Illustrative: ${NW.start.toLocaleString()} starting balance, ${NW.monthly}/month, {(NW.rate * 100).toFixed(0)}%
            average annual return, versus {(NW.idleRate * 100).toFixed(1)}% in checking. Not a forecast. Your numbers
            will differ.
          </p>
        </div>
      </Container>
    </Section>
  )
}

/* ============================================================================
   Free tools — the GTM engine, promoted onto the homepage
   ========================================================================== */

function Tools() {
  return (
    <Section variant="white" id="tools" className="border-y border-hairline scroll-mt-24">
      <Container maxWidth="wide">
        <SectionHead
          eyebrow="Free, no signup"
          title="Try the math before you trust us with anything."
          sub="Answer the question you're actually facing, in under a minute. No account, no email wall."
        />

        {/* Leads with the three present-day decisions. From the C2 session:
            "offer is present-day, retirement is hypothetical… I'd have seen the
            first two and stopped exploring." The rest live on /tools. */}
        {/* Six present-day tools now, so this reads 3 + 3. Centred wrap rather
            than a fixed grid because the count keeps moving and a stranded card
            on the last row looks like a bug. */}
        <div className="mt-14 flex flex-wrap justify-center gap-5">
          {PRESENT_DAY_TOOLS.map((t) => (
            <div
              key={t.href}
              className="flex basis-full sm:basis-[calc(50%-10px)] lg:basis-[calc(33.333%-13.34px)]"
            >
              <ToolCard tool={t} surface="homepage" background="canvas" headingLevel="h3" />
            </div>
          ))}
        </div>

        <div className="mt-10 text-center">
          <Link
            href="/tools"
            className="inline-flex items-center gap-2 rounded-full border border-brand-100 px-7 py-3.5 text-[16px] font-bold text-brand-700 transition hover:bg-brand-700/5"
          >
            See all {TOOL_COUNT_WORD} tools →
          </Link>
        </div>
      </Container>
    </Section>
  )
}

/* ============================================================================
   Trust — the one place the dark green earns its keep
   ========================================================================== */

function Trust() {
  const items = [
    { t: "Judgment-free, always", d: "No shame about your spending, your debt, or how late you think you started." },
    { t: "You stay in control", d: "WeLeap can’t move money. Ribbit shows the move and the math, and you decide whether to make it." },
    { t: "We don’t sell your data", d: "Not to advertisers, not to lenders, not to anyone. Read-only access via Plaid." },
    { t: "No ads", d: "We don’t show ads, and we don’t earn more when you pick one option over another." },
  ]
  return (
    <Section variant="canvas">
      <Container maxWidth="wide">
        <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#3d6b47] to-[#1c3524] p-9 md:p-14">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full"
            style={{ background: "radial-gradient(circle at 30% 30%, rgba(167,201,87,.20), transparent 70%)" }}
          />
          <div className="relative grid items-center gap-10 lg:grid-cols-[1fr_.52fr]">
            <div>
              <Eyebrow tone="light">Why you can relax</Eyebrow>
              <h2 className="mb-8 mt-3.5 text-balance text-[clamp(1.9rem,3.2vw,2.7rem)] font-extrabold leading-tight tracking-[-0.03em] text-white">
                Money help that won’t make you feel like an idiot.
              </h2>
              <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
                {items.map((it) => (
                  <div key={it.t}>
                    <div className="mb-2 flex items-center gap-2.5">
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#a7c957" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                      <span className="text-base font-bold text-white">{it.t}</span>
                    </div>
                    <p className="pl-[27px] text-[14.5px] leading-relaxed text-white/70">{it.d}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="hidden justify-center lg:flex">
              <Image
                src="/images/ribbit.png"
                alt=""
                width={260}
                height={260}
                className="w-[260px]"
                style={{ filter: "drop-shadow(0 26px 40px rgba(0,0,0,.35))" }}
              />
            </div>
          </div>
        </div>
      </Container>
    </Section>
  )
}

/* ============================================================================
   FAQ
   ========================================================================== */

function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <Section variant="canvas" id="faq" className="scroll-mt-24">
      <Container maxWidth="wide">
        <SectionHead eyebrow="Questions" title="The stuff you’re actually wondering." />
        <div className="mx-auto mt-12 max-w-[780px]">
          {HOME_FAQS.map((f, n) => {
            const isOpen = open === n
            return (
              <div key={f.q} className="border-b border-hairline">
                <button
                  onClick={() => setOpen(isOpen ? null : n)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-1 py-5 text-left"
                >
                  <span className="text-[17.5px] font-bold tracking-[-0.015em] text-ink">{f.q}</span>
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    aria-hidden
                    className={cn("shrink-0 transition-transform duration-200", isOpen ? "rotate-180 stroke-brand-700" : "stroke-faint")}
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
                {/* Collapsed with a grid row rather than `isOpen && …`. The
                    conditional meant five of the six answers were never in the
                    served HTML — invisible to a crawler, to an answer engine,
                    and to anyone reading with JavaScript off. The text is now
                    always in the DOM and the open/closed state is purely
                    visual. */}
                <div
                  className={cn(
                    "grid transition-[grid-template-rows] duration-200 ease-out",
                    isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                  )}
                >
                  {/* overflow-hidden establishes a block formatting context, so
                      the paragraph's bottom margin stays inside the collapsing
                      row instead of leaving a 20px gap under every closed
                      question. */}
                  <div className="overflow-hidden" aria-hidden={!isOpen}>
                    <p className="mb-5 max-w-[660px] pr-10 text-base leading-relaxed text-subtle">{f.a}</p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </Container>
    </Section>
  )
}

/* ============================================================================
   Closing + footer
   ========================================================================== */

function Closing() {
  return (
    <>
      <Section variant="canvas" className="pt-0">
        <Container maxWidth="narrow">
          <div className="mx-auto max-w-[760px] text-center">
            <h2 className="mb-4 text-balance text-[clamp(2.1rem,4vw,3.3rem)] font-extrabold leading-[1.06] tracking-[-0.035em] text-ink">
              Find out what your money should be doing.
            </h2>
            <p className="mb-8 text-[18.5px] leading-relaxed text-subtle">
              Connect your accounts and get your first Leap in about two minutes.
            </p>
            <EarlyAccessDialog signupType="cta" placement="cta_section">
              <Button className="rounded-full bg-brand-700 px-9 py-[17px] text-[17px] font-bold text-white shadow-pill transition hover:-translate-y-px hover:bg-brand-800">
                {APP_CTA_LABEL}
              </Button>
            </EarlyAccessDialog>
            {/* Was "Cancel whenever", which offers to undo a subscription that
                does not exist: the pricing page states there is no paid plan,
                no checkout and no card. Reading both in one visit makes the
                site look like it is describing a product it does not have.
                "You approve every move" replaced it, but implied WeLeap can
                move money once approved; access is read-only. All three
                closing CTAs now say the same true thing. */}
            <p className="mt-4 text-[13.5px] text-subtle">Free to start · No card · Read-only access</p>
          </div>
        </Container>
      </Section>

      <SiteFooter />
    </>
  )
}

/* ============================================================================
   Page
   ========================================================================== */

export default function Component() {
  return (
    <PageShell className="bg-canvas">
      <Hero />
      <Problem />
      <Voices />
      <How />
      <Leaps />
      <NetWorthReveal />
      <Tools />
      <Trust />
      <Faq />
      <Closing />
    </PageShell>
  )
}
