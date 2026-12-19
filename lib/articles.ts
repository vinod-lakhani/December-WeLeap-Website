/**
 * The /resources articles, in one place.
 *
 * Same reasoning as lib/tools.ts. The article data existed twice — once as a
 * `blogPosts` array on /resources driving the cards, once as prose inside each
 * article page — and the two had already drifted: /resources advertised the
 * emergency fund guide as a 6-minute read against the article's own 10, and the
 * credit score piece as 8 against its own 7. Nothing joined them, so nothing
 * caught it.
 *
 * Adding BlogPosting markup to twelve pages by hand would have made that three
 * copies. This is the single source: /resources renders the cards from it, and
 * each article page emits its own schema from it.
 *
 * `datePublished` is the date printed on the article itself, in ISO form. A
 * null suppresses `datePublished` in the schema rather than putting a guessed
 * publication date in front of Google.
 *
 * FOLDED ARTICLES (18 Dec 2026). Six thin, unindexed articles were merged into
 * stronger pages and their routes 308 to them (next.config.mjs):
 * emergency-fund-guess into emergency-fund, psychology-of-spending into
 * income-allocation, and featured-article, traditional-tools-fail,
 * adaptable-money-system and awareness-to-action into /about. They are gone
 * from here, so from /resources, the sitemap and every RelatedReading block.
 */

export interface Article {
  /** Route. The key everything joins on. */
  href: string
  /** Headline, as it appears on the card and in the schema. */
  title: string
  /** Card copy. Longer and more specific than `description`. */
  excerpt: string
  /** Meta description, and the schema description. */
  description: string
  /** ISO 8601 date from the byline printed on the article, or null if it has none. */
  datePublished: string | null
  /**
   * ISO date of the last substantive rewrite, shown as "Last updated" in the
   * byline and sent as the schema's `dateModified` and the sitemap's lastmod.
   * Omit it until the article is actually revised: the sitemap date is what
   * tells IndexNow and Google a page changed.
   */
  dateModified?: string
  author: string
  /** Reading time in minutes, as stated on the article itself. */
  readMinutes: number
  /** Card image, also used as the schema image. Site-root-relative. */
  image: string
  /** Card category chip. */
  category: string
  /** Lucide icon name; mapped to a component in the page that renders it. */
  icon: 'PiggyBank' | 'TrendingUp' | 'DollarSign' | 'CreditCard' | 'Wallet'
  /** The one article promoted at the top of /resources, and excluded from the grid. */
  featured?: true
}

export const ARTICLES: readonly Article[] = [
  {
    href: '/resources/income-allocation',
    title: 'Income Allocation: The Blueprint to Make Your Paycheck Work Smarter',
    excerpt: 'Tired of feeling behind? Learn the simple system to turn your income into a wealth-building engine.',
    description:
      'Needs, wants and savings is a starting point, not an answer. How to allocate income when you have a surplus.',
    datePublished: '2025-05-03',
    // The priority order from "Savings Allocation" folded in.
    dateModified: '2026-12-18',
    author: 'Vinod Lakhani',
    readMinutes: 9,
    image: '/images/income-allocation-resources.jpg',
    category: 'Retirement',
    icon: 'PiggyBank',
  },
  {
    href: '/resources/financial-autopilot',
    title: "Financial Autopilot Isn't Lazy. It's Smart",
    excerpt:
      'True automation turns your priorities into rules that run in the background, freeing up brain-space while staying aligned with your goals. Learn how to build a system that works for you.',
    description:
      'The decisions worth automating, the ones worth keeping manual, and how to tell them apart.',
    datePublished: '2025-07-28',
    author: 'Vinod Lakhani',
    readMinutes: 8,
    image: '/images/financial-autopilot.jpg',
    category: 'Investing',
    icon: 'TrendingUp',
  },
  {
    href: '/resources/the-rent-check-panic',
    title: "The Rent-Check Panic: Why Budgeting Isn't Enough (And What to Do Instead)",
    excerpt:
      'Learn why this happens and how to restructure your money habits for lasting control. This common experience has less to do with budgeting skills and more to do with how money flows through your life.',
    description:
      'The gap between signing a lease and realising what it left you, and how to see it before you sign.',
    datePublished: '2025-08-18',
    author: 'Vinod Lakhani',
    readMinutes: 5,
    image: '/images/rent-check-panic.jpeg',
    category: 'Saving',
    icon: 'PiggyBank',
  },
  {
    href: '/resources/emergency-fund',
    title: 'Building Your Emergency Fund: A Step-by-Step Guide',
    excerpt:
      "Learn how to build a safety net that protects you from life's unexpected expenses without derailing your financial goals.",
    description:
      'Three to six months of essential expenses, starting with $500. How to set your own number, how many months your savings cover now, and where to keep it.',
    datePublished: '2025-09-30',
    // Answer-first opening, and "Stop guessing your emergency fund" merged in.
    dateModified: '2026-12-18',
    author: 'Vinod Lakhani',
    readMinutes: 11,
    image: '/safety-net-financial-security.jpg',
    category: 'Emergency Planning',
    icon: 'DollarSign',
  },
  {
    href: '/resources/credit-score-myths',
    title: 'Credit Score Myths Debunked: What Really Matters',
    excerpt:
      'Cut through the misinformation and learn what actually impacts your credit score and how to improve it strategically.',
    description: 'The advice that sounds sensible, is repeated everywhere, and is quietly wrong.',
    datePublished: '2025-10-20',
    author: 'Vinod Lakhani',
    // The article's own byline says 7; the /resources card used to say 8.
    readMinutes: 7,
    image: '/credit-score-chart-myths.jpg',
    category: 'Credit',
    icon: 'CreditCard',
  },
  {
    href: '/resources/negotiate-your-offer',
    title: "Your first offer isn't the last number. Here's how to ask for more.",
    excerpt:
      'Most people never ask. What to ask for, how to ask without risking the offer, and why a few thousand at the start is worth far more than it looks.',
    description:
      'A first offer is an opening number. What to ask for, how to ask without risking the offer, and why a few thousand at the start is worth far more than it looks.',
    datePublished: '2026-10-28',
    // Answer-first opening, and links to the offer, internship and first
    // paycheck tools.
    dateModified: '2026-12-18',
    author: 'Vinod Lakhani',
    readMinutes: 5,
    image: '/images/negotiate-offer.jpg',
    category: 'Career',
    icon: 'TrendingUp',
    // Took the slot from "Why We Built WeLeap" when that folded into /about.
    featured: true,
  },
]

export const FEATURED_ARTICLE = ARTICLES.find((a) => a.featured)!
export const GRID_ARTICLES = ARTICLES.filter((a) => !a.featured)

/** Look an article up by its route, for use inside that route's page. */
export function articleByHref(href: string): Article | undefined {
  return ARTICLES.find((a) => a.href === href)
}

/**
 * "Aug 18, 2025" from "2025-08-18".
 *
 * Pinned to UTC: a bare YYYY-MM-DD parses as midnight UTC, and formatting that
 * in a timezone behind UTC silently renders the previous day.
 */
export function formatArticleDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}
