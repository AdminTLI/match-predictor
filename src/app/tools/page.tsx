import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/marketing/JsonLd";
import { MarketingBreadcrumbs } from "@/components/marketing/MarketingBreadcrumbs";
import { ResearchDisclaimer } from "@/components/marketing/ResearchDisclaimer";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { BRAND_NAME } from "@/lib/brand";
import { breadcrumbListJsonLd, buildMarketingMetadata } from "@/lib/marketing/site";
import { TOOL_PAGES } from "@/lib/marketing/tools";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Tools - Free football probability and expected value calculators",
  description:
    "Free research calculators for Poisson expected goals, implied probability, and expected value. Educational tools - not live tips.",
  path: "/tools",
});

export const revalidate = 3600;

export default function ToolsHubPage() {
  const crumbs = [
    { href: "/", label: "Home" },
    { href: "/tools", label: "Tools" },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <JsonLd
        data={breadcrumbListJsonLd(crumbs.map((c) => ({ name: c.label, path: c.href })))}
      />
      <MarketingBreadcrumbs items={crumbs} />
      <div className="mt-6">
        <SectionHeading
          eyebrow="Tools"
          title="Free football probability and expected value calculators."
          description={`Inspect the maths in public. League auto-fill and live ${BRAND_NAME} cards stay behind beta access - these tools teach the language.`}
          level="h1"
        />
      </div>

      <ResearchDisclaimer className="mt-8" />

      <ul className="mt-10 grid gap-6 sm:grid-cols-3">
        {TOOL_PAGES.map((tool) => (
          <li key={tool.slug} className="rounded-2xl border border-glass-border bg-surface/40 p-5">
            <h2 className="text-lg font-bold text-foreground">
              <Link href={`/tools/${tool.slug}`} className="hover:text-primary hover:underline">
                {tool.title}
              </Link>
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {tool.summary}
            </p>
          </li>
        ))}
      </ul>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/guides"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Read guides
        </Link>
        <Link
          href="/guides/fair-odds"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Fair odds guide
        </Link>
      </div>
    </div>
  );
}
