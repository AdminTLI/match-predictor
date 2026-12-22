import type { Metadata } from "next";
import Link from "next/link";
import { DisclaimerBanner } from "@/components/marketing/DisclaimerBanner";
import { ProductPreview } from "@/components/marketing/ProductPreview";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { BRAND_NAME } from "@/lib/brand";
import { COVERAGE_LEAGUES, CONTACT_EMAIL } from "@/lib/marketing/copy";
import { legalIdentityLine } from "@/lib/legal/identity";

import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "About - Match intelligence for football researchers",
  description: `What ${BRAND_NAME} builds: league-first football research, transparent standards, and beta access for adults who price fixtures carefully.`,
  path: "/about",
});

export const revalidate = 3600;

const STANDARDS = [
  {
    title: "One coherent score story",
    body: "Related markets should not contradict each other. Probabilities share one underlying match narrative.",
  },
  {
    title: "Research, not tips",
    body: "We publish estimates and compare tools. We do not sell certainty, guaranteed edges, or stake instructions.",
  },
  {
    title: "League-native coverage",
    body: `Focus stays on ${COVERAGE_LEAGUES.join(", ")} - the weekly club grind you actually research.`,
  },
  {
    title: "Protect the model",
    body: "We describe inputs and outputs. Weights, coefficients, and training recipes stay private.",
  },
];

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <SectionHeading
        eyebrow="About"
        title="About match intelligence for football researchers."
        description={`${BRAND_NAME} turns club match context into win probabilities, expected goals style estimates, fair odds, and Value Opportunities - for adults who price games carefully.`}
        level="h1"
      />

      <section className="mt-12 max-w-3xl space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        <p>
          {BRAND_NAME} started as a serious research stack for club football: ingest match context,
          rate teams, expand into score distributions, and surface market lines you can compare to
          books. The product is entertainment and research software - not a tipster service and not
          financial advice.
        </p>
        <p>
          Access is beta-gated. You request an invite, we review, and invited testers can sign in.
          This is not open registration, and sending the beta form does not create an account.
        </p>
        <p>
          Operator: {legalIdentityLine()}. Contact{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-primary underline">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
        <p>
          Questions about the research framing or beta access go to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-primary underline">
            {CONTACT_EMAIL}
          </a>
          . Public guides and calculators explain the vocabulary before you join.
        </p>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl font-bold text-foreground">Standards we hold</h2>
        <ul className="mt-6 grid gap-6 sm:grid-cols-2">
          {STANDARDS.map((item) => (
            <li key={item.title} className="border-l-2 border-primary/40 pl-4">
              <h3 className="text-base font-bold text-foreground">{item.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {item.body}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl font-bold text-foreground">What you see in product</h2>
        <div className="mt-6">
          <ProductPreview />
        </div>
      </section>

      <DisclaimerBanner className="mt-10" />

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/beta"
          className="rounded-full bg-slate-950 px-5 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
        >
          Join Beta
        </Link>
        <a
          href={`mailto:${CONTACT_EMAIL}`}
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Contact
        </a>
      </div>
    </div>
  );
}
