import type { Metadata } from "next";
import Link from "next/link";
import { DisclaimerBanner } from "@/components/marketing/DisclaimerBanner";
import { FeaturesMatchPreview } from "@/components/marketing/FeaturesMatchPreview";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { BRAND_NAME } from "@/lib/brand";
import { LEAGUE_PAGES } from "@/lib/marketing/leagues";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Football prediction software features",
  description: `${BRAND_NAME} features: xG-style estimates, 1X2/BTTS/totals, fair-odds compare, and league hubs for club research. After beta, a 14-day Oracle trial. Estimates only.`,
  path: "/features",
});

export const revalidate = 3600;

const FEATURES = [
  {
    title: "App hub",
    body: "Live scores, upcoming fixtures, and standings for the leagues you follow - one place to scan the slate before you dig into lines.",
  },
  {
    title: "Predict workflow",
    body: "Generate club match estimates with win probabilities, expected goals style outputs, and market views in a single research card.",
  },
  {
    title: "League Hub & xG",
    body: "Team strength context and xG-style tables for club competitions - stay inside the fixture grind.",
  },
  {
    title: "Core markets",
    body: "1X2, BTTS, and O/U lines from one coherent score story, so related markets do not contradict each other.",
  },
  {
    title: "Expanded markets",
    body: "Handicaps and props where coverage is available - still framed as model estimates, not tips.",
  },
  {
    title: "Fair odds & +EV compare",
    body: "Paste or autofill bookmaker decimal odds and compare them to model-implied fair prices. Edge is informational.",
  },
  {
    title: "Value Opportunities",
    body: "Confidence tiers, historical edge context, Kelly-style sizing language, and Flag / Watch / Pass triage - research framing only.",
  },
  {
    title: "Prediction history & reports",
    body: "Keep a trail of generated cards and export research reports where available.",
  },
  {
    title: "Oracle AI chat (coming soon)",
    body: "Ask match questions and research prompts against platform context. Included on Oracle - shipping soon. Answers stay entertainment / research only.",
  },
];

export default function FeaturesPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <SectionHeading
        eyebrow="Features"
        title="Football prediction software for the weekly league grind."
        description={`${BRAND_NAME} is league-first: hubs, markets, fair-odds tools, and Value Opportunities for club fixtures. Estimates only - never a guaranteed edge.`}
        level="h1"
      />

      <div className="mt-10">
        <FeaturesMatchPreview />
      </div>

      <section id="coverage" className="mt-14 scroll-mt-24">
        <h2 className="text-2xl font-bold text-foreground">Coverage</h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          Club product focus across eight leagues.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {LEAGUE_PAGES.map((league) => (
            <Link
              key={league.slug}
              href={`/leagues/${league.slug}`}
              className="glass-chip rounded-full px-4 py-2 text-sm font-semibold text-foreground hover:text-primary"
            >
              {league.name}
            </Link>
          ))}
        </div>
      </section>

      <div className="mt-12 grid gap-8 sm:grid-cols-2">
        {FEATURES.map((feature) => (
          <article key={feature.title} className="border-l-2 border-primary/40 pl-4">
            <h2 className="text-xl font-bold text-foreground">{feature.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {feature.body}
            </p>
          </article>
        ))}
      </div>

      <p className="mt-10 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        After beta, finishing account setup starts a 14-day Oracle trial. Pulse, Edge, and Oracle are
        listed on the pricing page. Annual plans renew each year.
      </p>

      <DisclaimerBanner className="mt-10" />

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/beta"
          className="rounded-full bg-slate-950 px-5 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
        >
          Join Beta
        </Link>
        <Link
          href="/methodology"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          How models work
        </Link>
        <Link
          href="/tools/poisson-xg"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Expected goals calculator
        </Link>
      </div>
    </div>
  );
}
