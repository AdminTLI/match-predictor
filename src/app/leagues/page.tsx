import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/marketing/JsonLd";
import { MarketingBreadcrumbs } from "@/components/marketing/MarketingBreadcrumbs";
import { ResearchDisclaimer } from "@/components/marketing/ResearchDisclaimer";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { BRAND_NAME } from "@/lib/brand";
import { LEAGUE_PAGES } from "@/lib/marketing/leagues";
import { breadcrumbListJsonLd, buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Leagues - Football coverage for probability research",
  description:
    "Club coverage across Premier League, Eredivisie, Serie A, Bundesliga, Championship, La Liga, Eerste Divisie, and Ekstraklasa - research pages, not tip lists.",
  path: "/leagues",
});

export const revalidate = 3600;

export default function LeaguesHubPage() {
  const crumbs = [
    { href: "/", label: "Home" },
    { href: "/leagues", label: "Leagues" },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <JsonLd
        data={breadcrumbListJsonLd(crumbs.map((c) => ({ name: c.label, path: c.href })))}
      />
      <MarketingBreadcrumbs items={crumbs} />
      <div className="mt-6">
        <SectionHeading
          eyebrow="Coverage"
          title="Football league coverage for probability research."
          description={`Educational coverage pages explain how ${BRAND_NAME} approaches each competition. Live fixtures and model cards stay inside the beta app.`}
          level="h1"
        />
      </div>

      <ResearchDisclaimer className="mt-8" />

      <ul className="mt-10 grid gap-6 sm:grid-cols-2">
        {LEAGUE_PAGES.map((league) => (
          <li key={league.slug} className="rounded-2xl border border-glass-border bg-surface/40 p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-muted">{league.region}</p>
            <h2 className="mt-2 text-xl font-bold text-foreground">
              <Link href={`/leagues/${league.slug}`} className="hover:text-primary hover:underline">
                {league.name}
              </Link>
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {league.summary}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
