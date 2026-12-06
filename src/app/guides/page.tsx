import type { Metadata } from "next";
import Link from "next/link";
import { MarketingBreadcrumbs } from "@/components/marketing/MarketingBreadcrumbs";
import { ResearchDisclaimer } from "@/components/marketing/ResearchDisclaimer";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { GUIDE_PAGES } from "@/lib/marketing/guides";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Football research guides",
  description:
    "DynamixG guides on fair odds, expected goals, Value Opportunities, BTTS/totals, and model reliability - research literacy without tipster noise.",
  path: "/guides",
});

export const revalidate = 3600;

export default function GuidesHubPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <MarketingBreadcrumbs
        items={[
          { href: "/", label: "Home" },
          { href: "/guides", label: "Guides" },
        ]}
      />
      <div className="mt-6">
        <SectionHeading
          eyebrow="Guides"
          title="Football research literacy for people who price fixtures."
          description="Original DynamixG explainers on probabilities, fair odds, and model reliability. No live tip lists - just the framing behind the product."
          level="h1"
        />
      </div>

      <ResearchDisclaimer className="mt-8" />

      <ul className="mt-10 grid gap-6 sm:grid-cols-2">
        {GUIDE_PAGES.map((guide) => (
          <li key={guide.slug} className="border-l-2 border-primary/40 pl-4">
            <h2 className="text-lg font-bold text-foreground">
              <Link href={`/guides/${guide.slug}`} className="hover:text-primary hover:underline">
                {guide.title}
              </Link>
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {guide.summary}
            </p>
          </li>
        ))}
      </ul>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/tools"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Free calculators
        </Link>
        <Link
          href="/methodology"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Methodology
        </Link>
      </div>
    </div>
  );
}
