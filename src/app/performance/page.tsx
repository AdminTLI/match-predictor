import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/marketing/JsonLd";
import { LeaguePerformanceTable } from "@/components/marketing/LeaguePerformanceTable";
import { MarketingBreadcrumbs } from "@/components/marketing/MarketingBreadcrumbs";
import { ResearchDisclaimer } from "@/components/marketing/ResearchDisclaimer";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { LANDING_PROOF_PRIMARY, LANDING_PROOF_SECONDARY } from "@/lib/marketing/copy";
import {
  breadcrumbListJsonLd,
  buildMarketingMetadata,
} from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Football model performance and reliability metrics",
  description:
    "Locked league reliability metrics for BTTS, O/U 2.5, 1X2, and double chance. Research hit rates - not subscriber betting P&L.",
  path: "/performance",
});

export const revalidate = 3600;

export default function PerformancePage() {
  const crumbs = [
    { href: "/", label: "Home" },
    { href: "/performance", label: "Performance" },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <JsonLd
        data={breadcrumbListJsonLd(crumbs.map((c) => ({ name: c.label, path: c.href })))}
      />
      <MarketingBreadcrumbs items={crumbs} />
      <div className="mt-6">
        <SectionHeading
          eyebrow="Performance"
          title="Locked league model reliability"
          description={`${LANDING_PROOF_PRIMARY} ${LANDING_PROOF_SECONDARY}`}
          level="h1"
        />
      </div>

      <ResearchDisclaimer className="mt-8" />

      <LeaguePerformanceTable />

      <section className="mt-12 max-w-3xl space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        <h2 className="text-xl font-bold text-foreground">How to read this page</h2>
        <p>
          These figures come from locked baseline evaluations on defined primary lines. They are
          research metrics for calibration and hit-rate context - not an audited betting ledger and
          not a promise that next week will match the table.
        </p>
        <p>
          Prefer larger samples. Compare markets within a league rather than chasing a single
          headline percentage. Pair this page with{" "}
          <Link href="/methodology" className="font-semibold text-primary underline">
            methodology
          </Link>{" "}
          and the{" "}
          <Link
            href="/guides/reading-model-reliability"
            className="font-semibold text-primary underline"
          >
            reliability guide
          </Link>
          .
        </p>
      </section>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/guides/reading-model-reliability"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Reliability guide
        </Link>
        <Link
          href="/sources"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Data sources
        </Link>
        <Link
          href="/signup"
          className="rounded-full bg-slate-950 px-5 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
        >
          Request beta access
        </Link>
      </div>
    </div>
  );
}
