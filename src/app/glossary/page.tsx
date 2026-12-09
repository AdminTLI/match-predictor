import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/marketing/JsonLd";
import { MarketingBreadcrumbs } from "@/components/marketing/MarketingBreadcrumbs";
import { ResearchDisclaimer } from "@/components/marketing/ResearchDisclaimer";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { GLOSSARY_TERMS } from "@/lib/marketing/glossary";
import {
  breadcrumbListJsonLd,
  buildMarketingMetadata,
  definedTermSetJsonLd,
} from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Glossary - Football research terms for odds and expected goals",
  description:
    "Definitions for 1X2, xG, fair odds, implied probability, edge, Value Opportunities, BTTS, O/U, calibration, and more - football research vocabulary.",
  path: "/glossary",
});

export const revalidate = 3600;

export default function GlossaryPage() {
  const crumbs = [
    { href: "/", label: "Home" },
    { href: "/glossary", label: "Glossary" },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
      <JsonLd
        data={[
          breadcrumbListJsonLd(crumbs.map((c) => ({ name: c.label, path: c.href }))),
          definedTermSetJsonLd({
            name: "Football research glossary",
            description:
              "Shared vocabulary for match probabilities, fair odds, and Value Opportunities research.",
            path: "/glossary",
            terms: GLOSSARY_TERMS,
          }),
        ]}
      />
      <MarketingBreadcrumbs items={crumbs} />
      <div className="mt-6">
        <SectionHeading
          eyebrow="Glossary"
          title="Football research vocabulary"
          description="Shared definitions so guides, tools, and product cards use the same language. Research framing only."
          level="h1"
        />
      </div>

      <ResearchDisclaimer className="mt-8" />

      <dl className="mt-10 space-y-6">
        {GLOSSARY_TERMS.map((term) => (
          <div key={term.name} className="border-l-2 border-primary/40 pl-4">
            <dt className="text-lg font-bold text-foreground">{term.name}</dt>
            <dd className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {term.description}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/guides"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Guides
        </Link>
        <Link
          href="/tools"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Tools
        </Link>
      </div>
    </div>
  );
}
