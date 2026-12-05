import type { Metadata } from "next"
import { DEFAULT_OG_IMAGE } from '@/lib/og-image'
import { ArrowLeft, Calendar, Clock, User } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { EarlyAccessDialog } from "@/components/early-access-dialog"
import { PageShell, Section, Container, SiteFooter } from "@/components/layout"
import { TYPOGRAPHY } from "@/lib/layout-constants"
import { cn } from "@/lib/utils"
import { ArticleJsonLd } from '@/components/ArticleJsonLd'

export const metadata: Metadata = {
  title: 'Why traditional money tools fail',
  description:
    'Budgeting apps tell you what happened. They almost never tell you what to do next.',
  alternates: { canonical: '/resources/traditional-tools-fail' },
  openGraph: {
    title: 'Why traditional money tools fail | WeLeap',
    description: 'Budgeting apps tell you what happened. They almost never tell you what to do next.',
    url: '/resources/traditional-tools-fail',
    images: [DEFAULT_OG_IMAGE],
  },
}


export default function TraditionalToolsFailPage() {
  return (
    <PageShell>
      <ArticleJsonLd href="/resources/traditional-tools-fail" />
      {/* Hero Section */}
      <Section variant="white" isHero>
        <Container maxWidth="narrow">
          <Link href="/resources" className={cn("inline-flex items-center text-brand-700 hover:text-brand-800 mb-6 md:mb-8", TYPOGRAPHY.subtext)}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Resources
          </Link>

          <div className="flex items-center gap-4 text-sm text-gray-500 mb-4">
            <div className="flex items-center gap-1">
              <Calendar className="w-4 h-4" />
              May 24, 2025
            </div>
            <div className="flex items-center gap-1">
              <Clock className="w-4 h-4" />
              10 min read
            </div>
            <div className="flex items-center gap-1">
              <User className="w-4 h-4" />
              Vinod Lakhani
            </div>
          </div>

          <h1 className={cn(TYPOGRAPHY.h1, "text-gray-900 mb-4 md:mb-6")}>
            Why Traditional Financial Tools Fail Builders
          </h1>

          <p className={cn(TYPOGRAPHY.body, "text-gray-600 leading-relaxed mb-6 md:mb-8")}>
            Ready to grow your wealth, not just measure it? Here's why you need more than a budgeting app.
          </p>

          <div className="mt-6 md:mt-8">
            <Image
              src="/images/traditional-tools-fail.png"
              alt="Plan, Act, Adapt cycle illustration"
              width={1040}
              height={545}
              priority
              sizes="(max-width: 896px) 100vw, 848px"
              className="w-full h-auto rounded-2xl shadow-lg"
            />
          </div>
        </Container>
      </Section>

      {/* Article Content */}
      <Section variant="white">
        <Container maxWidth="narrow">
          <article className="prose prose-lg max-w-none">
            <div className={cn(TYPOGRAPHY.body, "text-gray-700 space-y-4 md:space-y-6")}>
              <p>
                Most financial tools are glorified rearview mirrors. They track where your money's been. Charts,
                categories, even little guilt trips when you overspend. It's informative, sure. But if you're the kind of
                person who's actually looking to build wealth (not just observe it), all those reports won't move you
                forward.
              </p>

              <p>Here's why the old approaches fall short for true Builders:</p>

              <ul className={cn("list-disc pl-5 md:pl-6 space-y-2", TYPOGRAPHY.body, "text-gray-700")}>
                <li>
                  <strong>They're backwards-focused.</strong> Knowing what you spent last month won't help you make
                  tomorrow's smarter move.
                </li>
                <li>
                  <strong>They're inflexible.</strong> Real life isn't a static budget. Promotions, side hustles, surprise
                  expenses all demand financial agility.
                </li>
                <li>
                  <strong>They serve products, not people.</strong> Too many tools are built to sell their agenda, not to
                  advance your goals.
                </li>
              </ul>

              <p>
                What's the alternative? Managing money like a living, breathing system. That's where the Plan → Act →
                Adapt cycle comes in.
              </p>

              <h3 className={cn(TYPOGRAPHY.h3, "text-gray-900 mt-8 md:mt-10 mb-4")}>1. Plan – Get clear on what you want</h3>
              <p>
                A real plan isn't a spreadsheet prison; it's clarity on what's coming in, what's going out, and where your
                next dollar should go.
              </p>
              <p>
                <strong>Example:</strong> Targeting $5K in credit card debt? Set a simple plan: $300/month to pay it down,
                $200/month to build savings, the rest for your expenses.
              </p>

              <h3 className={cn(TYPOGRAPHY.h3, "text-gray-900 mt-8 md:mt-10 mb-4")}>2. Act – Turn intention into progress</h3>
              <p>
                Most people stall at the planning stage. But real momentum comes from action: setting up auto-saves,
                automating investments, using your raise with purpose instead of letting it slip away.
              </p>
              <p>
                <strong>Example:</strong> Auto-transfer $300 to debt and $200 to savings as soon as payday hits. Progress
                becomes automatic.
              </p>

              <h3 className={cn(TYPOGRAPHY.h3, "text-gray-900 mt-8 md:mt-10 mb-4")}>3. Adapt – Flex as life changes</h3>
              <p>
                Careers shift, priorities evolve, curveballs happen. Adaptation keeps you moving forward, not starting
                from scratch.
              </p>
              <p>
                <strong>Example:</strong> A raise? Increase your debt payments. Unexpected bill? Hit pause for a
                month, without dismantling your entire plan.
              </p>

              <h3 className={cn(TYPOGRAPHY.h3, "text-gray-900 mt-8 md:mt-10 mb-4")}>Takeaway</h3>
              <p>
                If you're serious about building wealth (not just tracking your expenses), ditch tools that only look back.
                Choose one that helps you decide where your money goes next.
              </p>
              <p>
                Join our waitlist at{" "}
                <a href="https://www.weleap.ai" className="text-brand-700 underline underline-offset-2 hover:text-brand-800">
                  www.weleap.ai
                </a>{" "}
                and be first to try WeLeap's adaptive money system.
              </p>
            </div>
          </article>
        </Container>
      </Section>

      {/* CTA Section */}
      <Section variant="white" className="text-center">
        <Container maxWidth="narrow">
          <EarlyAccessDialog signupType="resource">
            <Button className="bg-brand-700 hover:bg-brand-800 text-white px-8 md:px-10 py-3 md:py-4 rounded-xl font-medium shadow-lg transition-all duration-200 hover:shadow-xl">
              Create free account
            </Button>
          </EarlyAccessDialog>
          <p className={cn(TYPOGRAPHY.body, "text-gray-600 mt-4 md:mt-6")}>
            Let's build a future where real finance meets real life.
          </p>
        </Container>
      </Section>

      {/* Footer */}
      <SiteFooter />
    </PageShell>
  )
}
