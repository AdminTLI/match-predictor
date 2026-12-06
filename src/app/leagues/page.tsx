import type { Metadata } from "next";
import Link from "next/link";
import { MarketingBreadcrumbs } from "@/components/marketing/MarketingBreadcrumbs";
import { ResearchDisclaimer } from "@/components/marketing/ResearchDisclaimer";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { LEAGUE_PAGES } from "@/lib/marketing/leagues";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Football league coverage",
  description:
    "DynamixG club coverage across Premier League, Eredivisie, Serie A, Bundesliga, Championship, La Liga, Eerste Divisie, and Ekstraklasa - research pages, not tip lists.",
  path: "/leagues",
});

export const revalidate = 3600;

export default function LeaguesHubPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <MarketingBreadcrumbs
        items={[
          { href: "/", label: "Home" },
          { href: "/leagues", label: "Leagues" },
        ]}
      />
      <div className="mt-6">
        <SectionHeading
          eyebrow="Coverage"
          title="Eight club leagues for match intelligence research."
          description="Educational coverage pages explain how DynamixG approaches each competition. Live fixtures and model cards stay inside the beta app."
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
