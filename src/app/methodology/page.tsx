import type { Metadata } from "next";
import Link from "next/link";
import { DisclaimerBanner } from "@/components/marketing/DisclaimerBanner";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { BRAND_NAME } from "@/lib/brand";
import { CONTACT_EMAIL } from "@/lib/marketing/copy";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Football model methodology for xG and win probability",
  description: `How ${BRAND_NAME} turns form, lineups, and xG-style context into win probabilities, score distributions, and fair odds. No public tip lists.`,
  path: "/methodology",
});

export const revalidate = 3600;

const INPUTS = [
  {
    title: "Form & history",
    body: "Recent club results and longer historical patterns help set a baseline for how teams create and concede chances.",
  },
  {
    title: "Lineups & availability",
    body: "Squad context matters. When lineup information is available, models can adjust for who is likely to start.",
  },
  {
    title: "Match conditions",
    body: "Weather and broader match context refine expected game state - never as a single magic knob.",
  },
  {
    title: "Competition strength",
    body: "League-level strength framing keeps ratings comparable across competitions without pretending every league is identical.",
  },
  {
    title: "Odds context",
    body: "Book prices and sharp-book references inform fair-odds compare and Value Opportunities - they do not replace the model score story.",
  },
];

const OUTPUTS = [
  {
    title: "xG-style estimates",
    body: "Expected goals style numbers summarise how many goals each side is estimated to create in the match.",
  },
  {
    title: "Score distributions",
    body: "Those estimates expand into a score matrix so individual scorelines and markets share one coherent story.",
  },
  {
    title: "Market probabilities",
    body: "1X2, BTTS, O/U, handicaps, and related lines are derived from that distribution - research percentages, not tips.",
  },
  {
    title: "Fair-odds & Value Opportunities",
    body: "Model probabilities become fair decimal prices. Confidence tiers, edge context, and Kelly-style stake language help you triage lines - still research-only.",
  },
];

const VO_POINTS = [
  "Confidence tiers calibrated from locked historical evaluations (Strong / Moderate / Weak / None style language).",
  "Edge vs book when prices are available - informational, not a stake order.",
  "Fractional Kelly-style sizing language with bankroll caps - you decide whether to act.",
  "Flag / Watch / Pass actions as a triage filter, not advice to wager.",
];

export default function MethodologyPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <SectionHeading
        eyebrow="Methodology"
        title="How football models estimate win probability and expected goals."
        description={`${BRAND_NAME} club models turn league match context into probabilities. We describe categories of inputs and outputs - not weights, coefficients, or training recipes.`}
        level="h1"
      />

      <DisclaimerBanner className="mt-8">
        Model outputs are statistical estimates for entertainment and research. They are not
        predictions of certainty, not betting advice, and not a claim that any algorithm
        &quot;works&quot; in every sample. You can lose money. 18+.
      </DisclaimerBanner>

      <section className="mt-12 max-w-3xl space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        <h2 className="text-xl font-bold text-foreground">Who, how, and why</h2>
        <p>
          <span className="font-semibold text-foreground">Who:</span> {BRAND_NAME} is operated from
          Breda, The Netherlands, for adults researching club football markets. Contact{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-primary underline">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
        <p>
          <span className="font-semibold text-foreground">How:</span> league-native pipelines turn
          form, lineup context, conditions, competition strength, and odds context into a score
          distribution, then into market probabilities and fair-odds compare tools.
        </p>
        <p>
          <span className="font-semibold text-foreground">Why:</span> to give researchers clearer
          model cards than tipster feeds - not to sell certainty or stake instructions.
        </p>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-bold text-foreground">High-level pipeline</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-4">
          {["Ratings", "xG-style estimates", "Score distribution", "Market probs"].map(
            (step, index) => (
              <li key={step} className="border-l-2 border-primary/40 pl-4 sm:border-l-0 sm:pl-0 sm:text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-primary">
                  {index + 1}
                </p>
                <p className="mt-2 text-sm font-bold text-foreground">{step}</p>
              </li>
            )
          )}
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-bold text-foreground">What goes in</h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          {INPUTS.map((item) => (
            <article key={item.title} className="border-l-2 border-primary/40 pl-4">
              <h3 className="text-lg font-bold text-foreground">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-bold text-foreground">What comes out</h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          {OUTPUTS.map((item) => (
            <article key={item.title} className="border-l-2 border-primary/40 pl-4">
              <h3 className="text-lg font-bold text-foreground">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-bold text-foreground">Value Opportunities (no formulas)</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-600 dark:text-slate-400">
          We publish what the layer includes - not the equations. Exact shrink factors, thresholds,
          and calibration knobs stay private.
        </p>
        <ul className="mt-6 space-y-3">
          {VO_POINTS.map((point) => (
            <li key={point} className="flex gap-3 text-sm text-slate-700 dark:text-slate-300">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12 border-t border-glass-border pt-8">
        <h2 className="text-lg font-bold text-foreground">What we do not publish</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Exact feature weights, proprietary coefficients, training recipes, and internal
          calibration knobs stay private. That protects the product and avoids implying a fixed
          formula that will always beat a market.
        </p>
      </section>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/features"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          See features
        </Link>
        <Link
          href="/performance"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Performance
        </Link>
        <Link
          href="/sources"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Data sources
        </Link>
        <Link
          href="/guides"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Guides
        </Link>
        <Link
          href="/tools/poisson-xg"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Expected goals calculator
        </Link>
        <Link
          href="/disclaimer"
          className="rounded-full px-5 py-2.5 text-sm font-semibold text-primary hover:underline"
        >
          Read disclaimer
        </Link>
      </div>
    </div>
  );
}
