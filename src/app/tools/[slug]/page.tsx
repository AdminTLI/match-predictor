import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/marketing/JsonLd";
import { MarketingBreadcrumbs } from "@/components/marketing/MarketingBreadcrumbs";
import { ResearchDisclaimer } from "@/components/marketing/ResearchDisclaimer";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { ExpectedValueCalculator } from "@/components/marketing/tools/ExpectedValueCalculator";
import { ImpliedProbabilityCalculator } from "@/components/marketing/tools/ImpliedProbabilityCalculator";
import { PoissonXgCalculator } from "@/components/marketing/tools/PoissonXgCalculator";
import {
  breadcrumbListJsonLd,
  buildMarketingMetadata,
  faqPageJsonLd,
} from "@/lib/marketing/site";
import { TOOL_PAGES, getToolBySlug } from "@/lib/marketing/tools";

export const revalidate = 3600;

export function generateStaticParams() {
  return TOOL_PAGES.map((tool) => ({ slug: tool.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tool = getToolBySlug(slug);
  if (!tool) return {};
  return buildMarketingMetadata({
    title: tool.title,
    description: tool.description,
    path: `/tools/${tool.slug}`,
  });
}

const LIMITATIONS: Record<string, string[]> = {
  "poisson-xg": [
    "Assumes independent Poisson goal counts - real matches have correlation, red cards, and tactical shifts.",
    "Your xG inputs drive everything. Weak inputs produce tidy but misleading probabilities.",
    "This calculator is literacy, not live league model output.",
    "Fair odds here ignore bookmaker margin and liquidity.",
  ],
  "implied-probability": [
    "Bookmaker prices include margin, so a full market's implied probabilities often sum above 100%.",
    "Converting one price does not tell you whether the market is efficient.",
    "Use this before fair-odds compare, not as a tip generator.",
  ],
  "expected-value": [
    "Edge is informational disagreement, not a stake order.",
    "A large positive edge can mean the model is wrong as easily as the book is soft.",
    "No bankroll, limit, or risk rules are applied here.",
    "Past model edges are not indicative of future results.",
  ],
};

const POISSON_FAQS = [
  {
    q: "How do I use this expected goals calculator?",
    plain:
      "Enter home and away expected goals. The calculator builds a Poisson score matrix and turns it into 1X2 probabilities, BTTS, totals, and fair decimal odds.",
  },
  {
    q: "Is this the live BeyondxG league model?",
    plain:
      "No. This is independent Poisson teaching math. Live league cards use richer club models behind beta access.",
  },
  {
    q: "Can I use this as soccer expected points or match tips?",
    plain:
      "No. The outputs are illustrative probabilities and fair odds for research. They are not tips, stake instructions, or expected points forecasts.",
  },
] as const;

const WORKFLOWS: Record<string, string[]> = {
  "poisson-xg": [
    "Enter illustrative home and away expected goals.",
    "Read 1X2 probabilities and fair decimal odds from the score matrix.",
    "Compare the shape of BTTS and over 2.5 with the match-odds story.",
    "Move to the methodology and guides pages for the product framing.",
  ],
  "implied-probability": [
    "Paste a decimal book price.",
    "Read the implied probability.",
    "Optionally convert a model probability back into fair odds.",
    "Use the expected value calculator if you want edge language.",
  ],
  "expected-value": [
    "Enter a research probability for one defined outcome.",
    "Enter the bookmaker decimal odds for the same outcome.",
    "Read fair odds, book-implied probability, and informational edge.",
    "Treat any positive edge as a prompt to read more - not a bet slip.",
  ],
};

export default async function ToolPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getToolBySlug(slug);
  if (!tool) notFound();

  const crumbs = [
    { href: "/", label: "Home" },
    { href: "/tools", label: "Tools" },
    { href: `/tools/${tool.slug}`, label: tool.title },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
      <JsonLd
        data={[
          breadcrumbListJsonLd(crumbs.map((c) => ({ name: c.label, path: c.href }))),
          ...(tool.slug === "poisson-xg" ? [faqPageJsonLd([...POISSON_FAQS])] : []),
        ]}
      />
      <MarketingBreadcrumbs items={crumbs} />
      <div className="mt-6">
        <SectionHeading
          eyebrow="Calculator"
          title={tool.h1}
          description={tool.summary}
          level="h1"
        />
      </div>

      <ResearchDisclaimer className="mt-8" />

      <div className="mt-8">
        {tool.slug === "poisson-xg" ? <PoissonXgCalculator /> : null}
        {tool.slug === "implied-probability" ? <ImpliedProbabilityCalculator /> : null}
        {tool.slug === "expected-value" ? <ExpectedValueCalculator /> : null}
      </div>

      <section className="mt-12">
        <h2 className="text-xl font-bold text-foreground">Suggested workflow</h2>
        <ol className="mt-4 space-y-3">
          {WORKFLOWS[tool.slug].map((step, index) => (
            <li key={step} className="flex gap-3 text-sm text-slate-700 dark:text-slate-300">
              <span className="font-bold text-primary">{index + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-bold text-foreground">Limitations</h2>
        <ul className="mt-4 space-y-3">
          {LIMITATIONS[tool.slug].map((item) => (
            <li key={item} className="flex gap-3 text-sm text-slate-700 dark:text-slate-300">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {tool.slug === "poisson-xg" ? (
        <section className="mt-12">
          <h2 className="text-xl font-bold text-foreground">Expected goals calculator FAQ</h2>
          <dl className="mt-4 space-y-4">
            {POISSON_FAQS.map((item) => (
              <div key={item.q}>
                <dt className="text-sm font-bold text-foreground">{item.q}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.plain}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <section className="mt-12 border-t border-glass-border pt-8">
        <h2 className="text-lg font-bold text-foreground">Related research</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/guides/fair-odds"
            className="rounded-full border border-glass-border bg-surface px-4 py-2 text-sm font-semibold"
          >
            Fair odds guide
          </Link>
          <Link
            href="/guides/expected-goals"
            className="rounded-full border border-glass-border bg-surface px-4 py-2 text-sm font-semibold"
          >
            Expected goals guide
          </Link>
          <Link
            href="/methodology"
            className="rounded-full border border-glass-border bg-surface px-4 py-2 text-sm font-semibold"
          >
            Methodology
          </Link>
          <Link
            href="/beta"
            className="rounded-full bg-slate-950 px-4 py-2 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
          >
            Join Beta
          </Link>
        </div>
      </section>
    </div>
  );
}
