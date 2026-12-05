/**
 * The free tools, in one place.
 *
 * These are the top of the funnel — no signup, no email wall — so they're
 * referenced from the header, the homepage, /tools and the footer. Keeping the
 * list here stops those surfaces drifting apart.
 *
 * `question` is what a visitor is actually trying to answer, in their words.
 * It does more work on a card than a feature description does.
 *
 * `cta` is the promise of what you get, in the user's own voice — the same
 * voice as every action in the product ("Get my first Leap", "Find my target").
 * A generic "Open tool" was the one place on the site still speaking generic UI
 * voice, and it left the card's question hanging without an answer.
 *
 * `slug` is the analytics id, and deliberately matches the `tool` value each
 * tool passes to `tool_cta_clicked`. That makes card click -> tool CTA a single
 * joinable funnel rather than two unrelated event streams.
 *
 * ORDER IS LOAD-BEARING, on three surfaces at once: the /tools grid, the
 * footer column, and the /create_link destination list. From the C2 session:
 * "I'd have seen the first two and stopped exploring." So the first two
 * entries are doing most of the work and the rest are a long tail.
 *
 * The list is a life sequence, not a difficulty ramp: offer, then the benefits
 * forms that offer turns into, then the plan for the money, then rent, then
 * the buffer, then where all of it leaves you. /tools lays out three to a row
 * above `sm`, so the sequence also has to survive being read in threes — and
 * it does. Row one is the new job in the order it happens. Row two is the
 * "am I OK" questions. Row three is debt, spending and saving.
 *
 * This replaced an ordering by how little a stranger had to have ready, which
 * led with Money Age because it needs nothing looked up. The trade is
 * deliberate and it is not free: Offer Letter needs an offer in hand, and
 * First Paycheck is worthless outside a roughly 30-day enrolment window, so
 * the two slots the C2 quote says get seen are now the two with the smallest
 * addressable audience. What pays for it is where the traffic comes from —
 * Money Age is the campaign front door and campaign links point straight at
 * /whats-my-money-age, so /tools is browsed by people who already arrived,
 * for whom intent is a better sort key than friction.
 *
 * `presentDay` marks the tools that answer a decision someone is facing right
 * now, as opposed to a projection. From the C2 research session: "offer is
 * present-day, retirement is hypothetical… I'd have seen the first two and
 * stopped exploring." It no longer correlates with position, because the
 * sequence puts Emergency Fund fifth. Nothing reads PRESENT_DAY_TOOLS today —
 * the homepage stopped rendering these cards — so the flag is documentation
 * and a filter waiting for a caller, not a live ordering rule.
 */
export interface FreeTool {
  name: string
  question: string
  blurb: string
  cta: string
  href: string
  icon: string
  /** Analytics id — must match the `tool` value sent by this tool's AppCta. */
  slug: string
  presentDay: boolean
  /**
   * The last day the page or its calculator changed in a way a visitor can
   * see, as an ISO date. Set by hand when the page changes, from the commit
   * date, never from the clock: the sitemap's lastmod reads it, and a date
   * that moves on every deploy is the kind Google learns to ignore.
   */
  updated: string
  /**
   * The day the page first went live, as an ISO date: the commit that added
   * its route, read from git history. Fixed for the life of the page; it is
   * the JSON-LD `datePublished`.
   */
  published: string
}

export const FREE_TOOLS: FreeTool[] = [
  {

    name: "Offer Letter Analyzer",
    question: "Is this offer as good as it sounds?",
    blurb: "Seven numbers hide in an offer letter. See what the package is really worth.",
    cta: "Analyze my offer →",
    href: "/what-is-my-job-offer-worth",
    icon: "/images/tool-icons/trophy.png",
    slug: "offer",
    presentDay: true,
    updated: "2026-12-05",
    published: "2026-06-21",
  },
  {
    /**
     * The same question, one to two years earlier.
     *
     * A sophomore with an internship offer does not recognise themself in
     * "job offer" — the career-center feedback that produced this page — and
     * the package they are weighing has none of the parts the offer tool
     * prices. No match, no equity, no bonus. What they are asking is what
     * they clear for the term and whether they can afford to live there, so
     * the headline is what is left after housing, not total pay.
     *
     * Beside the offer tool because it is the same moment at a different
     * age, and because the full-time tool is where someone comparing an
     * hourly figure to a salary will go next.
     */
    name: "Internship Offer Analyzer",
    question: "What's my internship offer actually worth?",
    blurb: "Hourly, stipend or lump sum — see what you clear for the term, what housing takes, and what you keep.",
    cta: "Price my internship →",
    href: "/what-is-my-internship-offer-worth",
    icon: "/images/tool-icons/luggage.png",
    slug: "internship",
    presentDay: true,
    updated: "2026-12-05",
    published: "2026-10-19",
  },
  {
    /**
     * The narrowest tool here, and deliberately so.
     *
     * Every other one answers a question about money. This answers a question
     * about a FORM, in the week somebody has their employer's payroll portal
     * open and a field asking for a percentage. The window is short, it does
     * not reopen until the autumn, and the match never backfills — so the
     * urgency is real rather than manufactured, which is rare on a calculator.
     *
     * Placed second, behind the Offer Letter Analyzer, because that is the
     * order the two happen in: you accept the offer, then payroll asks you for
     * numbers. It is the sharpest tool on the site for the small number of
     * people in the week it describes, and worthless outside it.
     */
    name: "First Paycheck Setup",
    question: "What do I type into my benefits forms?",
    blurb: "Upload your offer and benefits guide. Get the exact numbers for the 401(k), HSA and W-4 boxes.",
    cta: "Set up my first paycheck →",
    href: "/first-paycheck-setup",
    icon: "/images/tool-icons/rocket.png",
    slug: "first_paycheck",
    presentDay: true,
    updated: "2026-12-05",
    published: "2026-09-10",
  },
  {
    /**
     * The second moment, six months after the first.
     *
     * The offer tool catches somebody the week they get an offer. This one
     * catches them the week their paycheck shrinks for the first time, which
     * for a May graduate is November. It is the wedge for last year's
     * graduates, who have no offer letter to upload and are not where the
     * offer tool's traffic comes from.
     *
     * Third in the sequence rather than beside the other debt tools, because
     * the audience is the one arriving from the two above it.
     */
    name: "First Loan Payment",
    question: "What does my student loan do to my paycheck?",
    blurb: "Grace period ending? See the payment, and what actually lands in your account after it.",
    cta: "See what lands →",
    href: "/first-student-loan-payment",
    icon: "/images/tool-icons/graduation-cap.png",
    slug: "first_loan_payment",
    presentDay: true,
    updated: "2026-12-05",
    published: "2026-09-15",
  },
  {

    // Was the "Leap Impact Simulator", which only ever modelled the 401(k)
    // rate and then handed off to the allocation engine for everything else.
    // That engine can now start from nothing, so the two are one tool and this
    // points at the full thing.
    //
    // Present-day despite sounding like planning: it opens on "you are leaving
    // $3,400 a year of your employer's money behind", which is a thing that is
    // true today, not a projection.
    name: "Money Plan",
    // Was "What should my money do, and in what order?". The ordering question
    // is answered by prose — every list-shaped result already owns it — while
    // the thing this tool alone does is take a real paycheck and split it. The
    // card now asks the question the page is targeting, and the blurb below
    // still says the order, so both signals survive on one card.
    question: "How should I split my paycheck?",
    blurb: "Match, safety buffer, debt, retirement — and the single move worth making first.",
    cta: "Build my plan →",
    // Renamed from /allocator, which was the internal name for the engine and
    // matched nothing anyone types. 308 in next.config.mjs. `slug` deliberately
    // stayed "allocator": it is the analytics id, and every event and saved
    // report keyed on it would otherwise lose its own history.
    href: "/how-should-i-split-my-paycheck",
    // Was a second rocket, which put two identical icons side by side in the
    // first row of /tools. A compass says the thing this tool alone does —
    // point at the one move worth making first.
    icon: "/images/tool-icons/compass.png",
    slug: "allocator",
    presentDay: true,
    updated: "2026-12-05",
    published: "2026-02-11",
  },
  {

    name: "Rent Affordability",
    question: "Can I actually afford this apartment?",
    blurb: "Turn a salary into a rent range you can live with — after tax, not before.",
    cta: "See what I can afford →",
    href: "/how-much-rent-can-i-afford",
    icon: "/images/tool-icons/home.png",
    slug: "rent",
    presentDay: true,
    updated: "2026-12-05",
    published: "2026-01-16",
  },
  {

    name: "Emergency Fund Target",
    question: "How much do I actually need saved?",
    blurb: "Not everyone needs six months. Find the number that fits your situation.",
    cta: "Find my target →",
    // Renamed from /emergency-fund-target, which was half product language:
    // "emergency fund" is what people type, "target" is ours, and nobody
    // searches the pair. 308 in next.config.mjs. Same reasoning as /offer,
    // /allocator, /smart-purchase-check and /net-worth-impact above — on a site
    // whose tools sit at flat top-level routes, the slug is the strongest
    // on-page signal, so it now says the query the page targets, which is the
    // question the h1 was already asking before the URL caught up.
    //
    // `slug` deliberately stayed "emergency_fund": it is the analytics id every
    // event in this tool's funnel joins on, and it did not move with the URL.
    // The per-tool events keep the old path too — `emergency_fund_page_view`
    // via `legacyPage` on ToolPageView, the six in EmergencyFundTool via the
    // annotated `PAGE` const there — because that is the value their history is
    // recorded under.
    //
    // `name` stayed as well. It is the card label, the breadcrumb leaf, the OG
    // eyebrow and the schema `name`, it is an accurate noun phrase for the
    // tool, and the card renders `question` directly beneath it — a question in
    // both slots would print near enough the same sentence twice.
    href: "/how-much-emergency-fund-do-i-need",
    icon: "/images/tool-icons/lock.png",
    slug: "emergency_fund",
    presentDay: false,
    updated: "2026-12-05",
    published: "2026-02-11",
  },
  {

    /**
     * The campaign front door.
     *
     * Present-day even though it reads like a projection: it answers a
     * question about right now — is my money older or younger than I am —
     * and it is the only tool here whose first screen asks for nothing a
     * visitor has to look up. Four taps and a slider, and a number lands
     * after the third.
     *
     * Deliberately does not lead with 401(k) vocabulary. The retirement
     * machinery sits behind the slider, which is where an audience that
     * bounces off "employer match" will still meet it.
     */
    name: "Money Age",
    question: "Is my money older than I am?",
    blurb: "One number for where you stand. Four taps, no account, no bank connection.",
    cta: "Find my money age →",
    href: "/whats-my-money-age",
    icon: "/images/tool-icons/sparkles.png",
    slug: "money_age",
    presentDay: true,
    updated: "2026-12-05",
    published: "2026-09-03",
  },
  {

    name: "Credit Card Payoff",
    question: "When will I finally be debt-free?",
    blurb: "Your payoff date, and how much sooner extra payments get you there.",
    cta: "Build my payoff plan →",
    href: "/credit-card-payoff",
    icon: "/images/tool-icons/move-debt.png",
    slug: "credit_card_payoff",
    presentDay: true,
    updated: "2026-12-05",
    published: "2026-02-11",
  },
  {

    name: "Buy Now, Pay Later",
    question: "Should I use buy now, pay later?",
    blurb: "Cash, pay in 4, or monthly financing — see which one actually leaves you better off.",
    cta: "Find the smarter move →",
    // Renamed from /smart-purchase-check, which was the internal product name
    // for the decision engine and matches nothing anyone types. 308 in
    // next.config.mjs. Same reasoning as /offer and /allocator above: on a site
    // whose tools sit at flat top-level routes, the slug is the strongest
    // on-page signal, so it now says the query the page targets.
    //
    // `slug` deliberately stayed "smart_purchase" — it is the analytics id
    // every event in this tool's funnel joins on, and it did not move with the
    // URL.
    //
    // `name` did move, from "Smart Purchase Check". It is the card label, the
    // breadcrumb leaf, the OG card headline and the schema `name`, and it named
    // the internal decision engine rather than the thing the page is about — so
    // the breadcrumb read "Smart Purchase Check" on a URL about buy now, pay
    // later. It stays a noun phrase rather than becoming the question, because
    // the card renders `question` directly beneath it.
    href: "/should-i-use-buy-now-pay-later",
    // Was smart-purchase.png, a pair of banknotes. Cash is one of the three
    // answers this tool weighs, not the question — so the icon argued for an
    // option before the page had asked anything. Shopping bags are the
    // purchase itself, which is what the decision is about.
    icon: "/images/tool-icons/shopping-bags.png",
    slug: "smart_purchase",
    presentDay: true,
    updated: "2026-12-05",
    published: "2026-08-17",
  },
  {

    name: "Monthly Saving Impact",
    // Was "Is $150 a month even worth it?". The amount is this tool's default,
    // not its subject — it is a slider — and the card, the OG card headline and
    // the H1 all had to be re-edited together every time someone thought about
    // changing it. The question now says the thing that does not move, and is
    // one of the phrasings the page targets.
    question: "Is saving a small amount worth it?",
    blurb: "One monthly change, compounded out to 1, 10 and 30 years.",
    cta: "See what it’s worth →",
    // Renamed from /net-worth-impact, the internal name for the projection:
    // it describes the output rather than the question, and nobody types it.
    // 308 in next.config.mjs. Same reasoning as /offer, /allocator and
    // /smart-purchase-check above. No dollar figure in the slug, deliberately —
    // the default amount can change without costing another redirect.
    //
    // `slug` deliberately stayed "net_worth_impact": it is the analytics id
    // every event in this tool's funnel joins on, and it did not move with the
    // URL.
    //
    // `name` did move, from "Net Worth Impact". Like the slug it described the
    // output of the projection rather than the subject, so the breadcrumb leaf
    // named a concept the URL, the H1 and the FAQ had all stopped using.
    href: "/what-is-saving-monthly-worth",
    // Was a second sparkles, sharing with Money Age. A seedling is the tool's
    // actual subject: a small amount, left alone, thirty years on.
    icon: "/images/tool-icons/seedling.png",
    slug: "net_worth_impact",
    presentDay: false,
    updated: "2026-12-05",
    published: "2026-08-17",
  },
]

/**
 * Who stands behind the calculators, for the byline under each one and the
 * JSON-LD `author`. One object so the visible line and the markup cannot name
 * different people. `role` matches the title on /about, which is where `href`
 * points and where a reader goes to check it.
 */
export const TOOL_AUTHOR = {
  name: "Vinod Lakhani",
  role: "Co-founder of WeLeap",
  href: "/about",
} as const

/** Where each calculator's assumptions and sources are written up. */
export function methodologyHref(tool: FreeTool): string {
  return `/methodology#${tool.slug}`
}

export const PRESENT_DAY_TOOLS = FREE_TOOLS.filter((t) => t.presentDay)

/**
 * Copy on three surfaces used to hardcode "Six calculators". Adding a seventh
 * meant three separate edits, and missing one would ship a wrong count to a
 * visitor who can see the grid. Derived instead.
 */
export const TOOL_COUNT = FREE_TOOLS.length
export const TOOL_COUNT_WORD =
  ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][
    TOOL_COUNT
  ] ?? String(TOOL_COUNT)

/**
 * The same word, capitalised for the start of a sentence.
 *
 * Three surfaces were each doing `charAt(0).toUpperCase() + slice(1)` inline —
 * /tools, /resources and now the /tools social card. Derived once here for the
 * same reason the count itself is: the thing that goes stale is the copy nobody
 * remembers is a copy.
 */
export const TOOL_COUNT_WORD_CAP = TOOL_COUNT_WORD.charAt(0).toUpperCase() + TOOL_COUNT_WORD.slice(1)
