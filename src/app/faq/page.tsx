import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DisclaimerBanner } from "@/components/marketing/DisclaimerBanner";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { JsonLd } from "@/components/marketing/JsonLd";
import { BRAND_NAME } from "@/lib/brand";
import { CONTACT_EMAIL, COVERAGE_LEAGUES } from "@/lib/marketing/copy";
import { PRICING_PLANS } from "@/lib/marketing/pricing";
import { buildMarketingMetadata, faqPageJsonLd } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "FAQ - Fair odds, xG, model accuracy, and beta access",
  description: `Common questions about ${BRAND_NAME}: fair odds, expected goals, model accuracy, leagues, pricing, and liability.`,
  path: "/faq",
});

export const revalidate = 3600;

const FAQS: { q: string; a: ReactNode; plain: string }[] = [
  {
    q: "Is BeyondxG betting advice?",
    plain:
      "No. BeyondxG provides statistical estimates for entertainment and research only. We do not tell you what to stake.",
    a: (
      <>
        No. {BRAND_NAME} provides statistical estimates for entertainment and research only. We do
        not tell you what to stake, and we are not responsible for gains or losses. See the{" "}
        <Link href="/disclaimer" className="font-semibold text-primary underline">
          disclaimer
        </Link>
        .
      </>
    ),
  },
  {
    q: "Who is this for?",
    plain:
      "Adults 18+ who research football markets and want clearer model probabilities - not tipster hype.",
    a: "Adults 18+ who research football markets and want clearer model probabilities, expected goals style estimates, and fair-odds style comparisons - not tipster hype.",
  },
  {
    q: "Which leagues do you cover?",
    plain: `Club research focuses on ${COVERAGE_LEAGUES.join(", ")}.`,
    a: (
      <>
        Club research focuses on {COVERAGE_LEAGUES.join(", ")}. See{" "}
        <Link href="/leagues" className="font-semibold text-primary underline">
          league coverage pages
        </Link>{" "}
        for competition-specific framing.
      </>
    ),
  },
  {
    q: "What are fair odds?",
    plain:
      "Fair odds are decimal prices implied by a model probability: fair odds = 1 ÷ probability. They help compare a research estimate with a bookmaker price.",
    a: (
      <>
        Fair odds are decimal prices implied by a model probability: fair odds = 1 ÷ probability.
        Read the{" "}
        <Link href="/guides/fair-odds" className="font-semibold text-primary underline">
          fair odds guide
        </Link>{" "}
        or try the{" "}
        <Link href="/tools/implied-probability" className="font-semibold text-primary underline">
          implied probability calculator
        </Link>
        .
      </>
    ),
  },
  {
    q: "How does expected goals relate to match probabilities?",
    plain:
      "Expected goals style estimates help ground team strength. BeyondxG expands context into a score distribution so 1X2, BTTS, and totals share one story.",
    a: (
      <>
        Expected goals style estimates help ground team strength. BeyondxG expands context into a
        score distribution so related markets stay coherent. See the{" "}
        <Link href="/guides/expected-goals" className="font-semibold text-primary underline">
          expected goals guide
        </Link>{" "}
        and the free{" "}
        <Link href="/tools/poisson-xg" className="font-semibold text-primary underline">
          expected goals calculator
        </Link>
        .
      </>
    ),
  },
  {
    q: "Is there a free expected goals calculator?",
    plain:
      "Yes. The public expected goals calculator turns home and away xG into 1X2 probabilities, BTTS, totals, and fair odds. It is teaching Poisson math, not live league model output.",
    a: (
      <>
        Yes. The public{" "}
        <Link href="/tools/poisson-xg" className="font-semibold text-primary underline">
          expected goals calculator
        </Link>{" "}
        turns home and away xG into 1X2 probabilities, BTTS, totals, and fair odds. It is teaching
        Poisson math, not live league model output.
      </>
    ),
  },
  {
    q: "Do you offer an Understat API or public data API?",
    plain:
      "No. BeyondxG does not publish a public API or an Understat API. Sources lists the provider categories used in the research stack.",
    a: (
      <>
        No. BeyondxG does not publish a public API or an Understat API. See{" "}
        <Link href="/sources" className="font-semibold text-primary underline">
          data sources
        </Link>{" "}
        for the provider categories used in the research stack.
      </>
    ),
  },
  {
    q: "Do you publish xG predictions today?",
    plain:
      "No public tip lists or match-slug prediction pages. The homepage can show fixture teasers. Full research tools stay behind invited sign-in.",
    a: (
      <>
        No public tip lists or match-slug prediction pages. The homepage can show fixture teasers.
        Full research tools stay behind invited sign-in. Public{" "}
        <Link href="/guides" className="font-semibold text-primary underline">
          guides
        </Link>{" "}
        and{" "}
        <Link href="/tools" className="font-semibold text-primary underline">
          calculators
        </Link>{" "}
        explain the research framing instead.
      </>
    ),
  },
  {
    q: "What are Value Opportunities?",
    plain:
      "A research layer that combines model prices, confidence context, and triage language. Not guaranteed value and not stake orders.",
    a: (
      <>
        A research layer that combines model prices, confidence context, and triage language. Not
        guaranteed value and not stake orders. Details are on the{" "}
        <Link href="/guides/value-opportunities" className="font-semibold text-primary underline">
          Value Opportunities guide
        </Link>
        .
      </>
    ),
  },
  {
    q: "How accurate are the models?",
    plain:
      "No model is perfectly calibrated every week. We publish league reliability hit rates for BTTS, O/U 2.5, 1X2, and DC from locked baselines as research metrics, not betting P&L.",
    a: (
      <>
        No model is perfectly calibrated every week. We publish league reliability hit rates for
        core markets (BTTS, O/U 2.5, 1X2, and DC) from locked baselines as research metrics - not a
        subscriber betting ledger. See the{" "}
        <Link href="/performance" className="font-semibold text-primary underline">
          performance page
        </Link>
        ,{" "}
        <Link href="/methodology" className="font-semibold text-primary underline">
          methodology
        </Link>
        , and the{" "}
        <Link
          href="/guides/reading-model-reliability"
          className="font-semibold text-primary underline"
        >
          reliability guide
        </Link>
        . Expect variance.
      </>
    ),
  },
  {
    q: "Do you publish live tips or match prediction pages?",
    plain:
      "No public tip lists or match-slug tip pages. The public homepage can show fixture teasers such as predicted xG and fair odds. Full value-board, predict tools, and research hubs stay behind invited sign-in.",
    a: (
      <>
        No public tip lists or match-slug tip pages. The public homepage can show fixture teasers
        such as predicted xG and fair odds. Full value-board, predict tools, and research hubs stay
        behind invited sign-in. Public{" "}
        <Link href="/guides" className="font-semibold text-primary underline">
          guides
        </Link>{" "}
        and{" "}
        <Link href="/tools" className="font-semibold text-primary underline">
          tools
        </Link>{" "}
        teach research framing instead.
      </>
    ),
  },
  {
    q: "Can I share my account or scrape the Service?",
    plain:
      "No. Accounts are personal. Scraping, bots, API abuse, and piping outputs into automated betting tools or competing models are not allowed.",
    a: (
      <>
        No. Accounts are personal. Scraping,
        bots, API abuse, and piping outputs into automated betting tools or competing models are not
        allowed. See the{" "}
        <Link href="/terms" className="font-semibold text-primary underline">
          Terms of Use
        </Link>
        .
      </>
    ),
  },
  {
    q: "Can I resell picks or get a commercial licence?",
    plain: `No resale or syndication without a separate written commercial licence. There is no public API. Contact ${CONTACT_EMAIL} for commercial requests.`,
    a: (
      <>
        No resale or syndication without a separate written commercial licence. There is no public
        API. Contact{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-primary underline">
          {CONTACT_EMAIL}
        </a>{" "}
        for commercial requests.
      </>
    ),
  },
  {
    q: "What is included in each tier?",
    plain: PRICING_PLANS.map((p) => `${p.name}: ${p.tagline}`).join(" "),
    a: (
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {PRICING_PLANS.map((plan) => (
          <li key={plan.id}>
            <span className="font-semibold text-foreground">{plan.name}</span>
            : {plan.tagline}
          </li>
        ))}
      </ul>
    ),
  },
  {
    q: "Do you offer annual pricing?",
    plain:
      "Yes. Pulse is €14.99 a month or €149.90 a year. Edge is €39.99 a month or €399.90 a year. Oracle is €99.99 a month or €999.90 a year. Prices include VAT. Annual plans renew each year.",
    a: "Yes. Pulse is €14.99 a month or €149.90 a year. Edge is €39.99 a month or €399.90 a year. Oracle is €99.99 a month or €999.90 a year. Prices include VAT. Monthly plans renew each month. Annual plans renew each year.",
  },
  {
    q: "How do cancellation and the 14-day withdrawal right work?",
    plain:
      "Cancel from the billing page. Access continues until the end of the paid period, except after the first annual year, when you can cancel and receive a refund for unused time. Paid digital access starts only after you request immediate access and acknowledge that the 14-day withdrawal right ends once access begins.",
    a: "Cancel from the billing page. Monthly plans and the first annual year stay available until the paid period ends. After the first annual year, you can cancel and receive a refund for the unused time. Because paid access is digital content supplied immediately, checkout asks you to request that access starts at once and to acknowledge that you lose the 14-day EU withdrawal right once access begins. If a renewal payment fails, access continues for 72 hours. After that, update the card to continue.",
  },
  {
    q: "Do you offer a free trial?",
    plain:
      "The beta is free. After beta, finishing account setup from the emailed link starts a 14-day Oracle trial. The trial does not charge a card. You can choose Pulse, Edge, or Oracle during the trial or after it ends.",
    a: "The beta is free. After beta, finishing account setup from the emailed link starts a 14-day Oracle trial. The trial does not charge a card and does not turn into a paid plan on its own. You can choose Pulse, Edge, or Oracle from Billing during the trial or after it ends.",
  },
  {
    q: "How does beta access work?",
    plain:
      "Join at /beta. We email a link to finish creating your username and password. Beta accounts use the product at no charge.",
    a: (
      <>
        Start on the{" "}
        <Link href="/beta" className="font-semibold text-primary underline">
          Join Beta
        </Link>{" "}
        page. We email a link so you can finish creating your username and password. Beta accounts
        use the product at no charge. After setup you are signed in and can open the app.
      </>
    ),
  },
  {
    q: "Where does the data come from?",
    plain: "Match statistics, odds, and weather come from third-party providers listed on Sources.",
    a: (
      <>
        Match statistics, odds, and weather come from third-party providers. See{" "}
        <Link href="/sources" className="font-semibold text-primary underline">
          data sources
        </Link>
        .
      </>
    ),
  },
  {
    q: "How do I contact you?",
    plain: `Email ${CONTACT_EMAIL}.`,
    a: (
      <>
        Email{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-primary underline">
          {CONTACT_EMAIL}
        </a>
        .
      </>
    ),
  },
];

export default function FaqPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
      <JsonLd data={faqPageJsonLd(FAQS)} />
      <SectionHeading
        eyebrow="FAQ"
        title="FAQ on fair odds, xG, accuracy, and beta access."
        description="Legal clarity first. Product second. Research framing throughout."
        level="h1"
      />

      <div className="mt-10 space-y-4">
        {FAQS.map((item) => (
          <details
            key={item.q}
            className="glass-surface group rounded-2xl p-5 open:pb-5"
          >
            <summary className="cursor-pointer list-none text-base font-bold text-foreground marker:content-none">
              <span className="flex items-center justify-between gap-3">
                {item.q}
                <span className="text-muted transition group-open:rotate-45">+</span>
              </span>
            </summary>
            <div className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {item.a}
            </div>
          </details>
        ))}
      </div>

      <DisclaimerBanner className="mt-8" />

      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/beta"
          className="rounded-full bg-slate-950 px-5 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
        >
          Join Beta
        </Link>
        <Link
          href="/guides"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Guides
        </Link>
        <Link
          href="/pricing"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          View pricing
        </Link>
      </div>
    </div>
  );
}
