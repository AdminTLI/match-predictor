import type { Metadata } from "next";
import Link from "next/link";
import { DisclaimerBanner } from "@/components/marketing/DisclaimerBanner";
import { LeaguePerformanceTable } from "@/components/marketing/LeaguePerformanceTable";
import { MarketingCta } from "@/components/marketing/MarketingCta";
import { MarketingHero } from "@/components/marketing/MarketingHero";
import { PricingCards } from "@/components/marketing/PricingCards";
import { ProductPreview } from "@/components/marketing/ProductPreview";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { BRAND_NAME } from "@/lib/brand";
import {
  COVERAGE_LEAGUES,
  DATA_STACK_TEASER,
  LANDING_PROOF_PRIMARY,
  LANDING_PROOF_SECONDARY,
} from "@/lib/marketing/copy";
import { LEAGUE_PAGES } from "@/lib/marketing/leagues";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: `${BRAND_NAME} - Football match probabilities, xG, and fair odds`,
  description:
    "Research win probabilities, expected goals, fair odds, and Value Opportunities across Premier League, Eredivisie, Serie A, Bundesliga, Championship, La Liga, Eerste Divisie, and Ekstraklasa.",
  path: "/",
});

export const revalidate = 3600;

export default function LandingPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-12">
      <MarketingHero />

      <section
        className="marketing-reveal marketing-reveal-delay-1 mt-10 sm:mt-14"
        aria-labelledby="coverage-heading"
      >
        <h2 id="coverage-heading" className="sr-only">
          League coverage
        </h2>
        <div className="flex flex-wrap justify-center gap-2">
          {LEAGUE_PAGES.map((league) => (
            <Link
              key={league.slug}
              href={`/leagues/${league.slug}`}
              className="glass-chip rounded-full px-3 py-1.5 text-xs font-semibold text-foreground hover:text-primary sm:px-4 sm:py-2 sm:text-sm"
            >
              {league.name}
            </Link>
          ))}
        </div>
      </section>

      <section className="marketing-reveal marketing-reveal-delay-2 mt-12 sm:mt-16">
        <SectionHeading
          eyebrow="Product"
          title="Research cards built for how you price games."
          description="Probabilities, fair odds, and Value Opportunities in one workflow - without tipster theatrics."
        />
        <div className="mt-6 sm:mt-8">
          <ProductPreview />
        </div>
      </section>

      <section className="marketing-reveal mt-12 sm:mt-16">
        <SectionHeading
          eyebrow="Performance"
          title="League model reliability."
          description={`${LANDING_PROOF_PRIMARY} ${LANDING_PROOF_SECONDARY}`}
        />
        <LeaguePerformanceTable />
        <div className="mt-6">
          <Link
            href="/performance"
            className="text-sm font-semibold text-primary hover:underline"
          >
            Open the full performance page
          </Link>
        </div>
      </section>

      <section className="mt-12 sm:mt-16">
        <SectionHeading
          eyebrow="Learn"
          title="Guides and free calculators."
          description="Public research literacy for fair odds, expected goals, and model edge - then request beta for live league cards."
        />
        <div className="mt-6 flex flex-wrap gap-3">
          <MarketingCta href="/guides">Browse guides</MarketingCta>
          <MarketingCta href="/tools" variant="secondary">
            Free calculators
          </MarketingCta>
          <MarketingCta href="/glossary" variant="secondary">
            Glossary
          </MarketingCta>
        </div>
      </section>

      <section className="mt-12 sm:mt-16">
        <SectionHeading
          eyebrow="Data"
          title="Where the numbers come from."
          description="We combine match feeds, odds, xG overlays, and weather so every card sits on transparent inputs."
        />
        <ul className="mt-6 grid gap-5 sm:mt-8 sm:grid-cols-2 sm:gap-6">
          {DATA_STACK_TEASER.map((item) => (
            <li key={item.name} className="border-l-2 border-primary/40 pl-4">
              <h3 className="text-base font-bold text-foreground">{item.name}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {item.detail}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
          Coverage: {COVERAGE_LEAGUES.join(", ")}. See{" "}
          <Link href="/sources" className="font-semibold text-primary underline">
            sources
          </Link>
          .
        </p>
      </section>

      <section className="mt-12 sm:mt-16">
        <SectionHeading
          eyebrow="Pricing"
          title="Start with beta access."
          description="Pulse, Edge, and Oracle tiers. Request access first - billing comes after approval."
          align="center"
        />
        <div className="mt-8">
          <PricingCards />
        </div>
      </section>

      <DisclaimerBanner className="mt-12" />
    </div>
  );
}
