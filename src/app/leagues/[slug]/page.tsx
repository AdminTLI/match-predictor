import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/marketing/JsonLd";
import { MarketingBreadcrumbs } from "@/components/marketing/MarketingBreadcrumbs";
import { ResearchDisclaimer } from "@/components/marketing/ResearchDisclaimer";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { BRAND_NAME } from "@/lib/brand";
import { LEAGUE_PAGES, getLeagueBySlug } from "@/lib/marketing/leagues";
import {
  breadcrumbListJsonLd,
  buildMarketingMetadata,
} from "@/lib/marketing/site";

export const revalidate = 3600;

export function generateStaticParams() {
  return LEAGUE_PAGES.map((league) => ({ slug: league.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const league = getLeagueBySlug(slug);
  if (!league) return {};
  return buildMarketingMetadata({
    title: `${league.name} - Probabilities, expected goals, and fair odds`,
    description: `${league.name} research with probabilities, expected goals style context, fair odds, and Value Opportunities framing. Not tipster picks.`,
    path: `/leagues/${league.slug}`,
  });
}

export default async function LeagueMarketingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const league = getLeagueBySlug(slug);
  if (!league) notFound();

  const crumbs = [
    { href: "/", label: "Home" },
    { href: "/leagues", label: "Leagues" },
    { href: `/leagues/${league.slug}`, label: league.name },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
      <JsonLd
        data={breadcrumbListJsonLd(crumbs.map((c) => ({ name: c.label, path: c.href })))}
      />
      <MarketingBreadcrumbs items={crumbs} />
      <div className="mt-6">
        <SectionHeading
          eyebrow={league.region}
          title={`${league.name} probabilities, expected goals, and fair odds`}
          description={league.summary}
          level="h1"
        />
      </div>

      <ResearchDisclaimer className="mt-8" />

      <section className="mt-10">
        <h2 className="text-xl font-bold text-foreground">Research focus</h2>
        <ul className="mt-4 space-y-3">
          {league.researchFocus.map((item) => (
            <li key={item} className="flex gap-3 text-sm text-slate-700 dark:text-slate-300">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-bold text-foreground">Markets in product</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {league.markets.map((market) => (
            <span
              key={market}
              className="glass-chip rounded-full px-3 py-1.5 text-xs font-semibold text-foreground"
            >
              {market}
            </span>
          ))}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Live {league.name} fixtures, probabilities, and Value Opportunities stay behind beta
          login. This page is coverage education only - no tip list and no public match URLs.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-bold text-foreground">Reliability context</h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Where locked baselines exist, {BRAND_NAME} publishes league hit rates for core markets on
          the{" "}
          <Link href="/performance" className="font-semibold text-primary underline">
            performance
          </Link>{" "}
          page. Read those figures with sample size and the{" "}
          <Link href="/methodology" className="font-semibold text-primary underline">
            methodology
          </Link>{" "}
          disclaimer in mind.
        </p>
      </section>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/signup"
          className="rounded-full bg-slate-950 px-5 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
        >
          Request beta access
        </Link>
        <Link
          href="/features"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          Features
        </Link>
        <Link
          href="/leagues"
          className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
        >
          All leagues
        </Link>
      </div>
    </div>
  );
}
