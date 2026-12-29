import type { Metadata } from "next";
import { Suspense } from "react";
import { MarketingHero } from "@/components/marketing/MarketingHero";
import { MarketingValueTeaser } from "@/components/marketing/MarketingValueTeaser";
import { HomeLeagueFixturesPanel } from "@/components/glpm/HomeLeagueFixturesPanel";
import { HomeLeagueStandingsPanel } from "@/components/glpm/HomeLeagueStandingsPanel";
import {
  HomeLiveScoresFallback,
  HomeLiveScoresSection,
} from "@/components/glpm/HomeLiveScoresSection";
import { redactPublicValueTeaser } from "@/lib/benchmark/redact-teaser";
import { loadTopValuePicksCached } from "@/lib/benchmark/top-value-picks";
import {
  emptyHomeLeagueBlocks,
  emptyHomeStandingsBlocks,
  loadHomeLeagueBlocks,
  loadHomeStandingsBlocks,
  toFixturesLeagues,
} from "@/lib/glpm/home-league-blocks";
import { redactPublicFixtureLeagues } from "@/lib/glpm/redact-public-board";
import { buildMarketingMetadata } from "@/lib/marketing/site";
import Link from "next/link";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Football prediction software with xG and fair odds",
  description:
    "BeyondxG turns club form, lineups, and xG-style context into win probabilities, expected goals, and fair odds across eight leagues. Research estimates only.",
  path: "/",
});

/** Live scores and fixtures use request-time data; do not prerender a stale board. */
export const dynamic = "force-dynamic";

export default async function LandingPage() {
  let fixturesLeagues = toFixturesLeagues(emptyHomeLeagueBlocks());
  let standingsBlocks = emptyHomeStandingsBlocks();
  let valuePicks: Awaited<ReturnType<typeof loadTopValuePicksCached>> = [];

  try {
    const leagueBlocksP = loadHomeLeagueBlocks().catch((error) => {
      console.warn("[landing] league blocks load failed", error);
      return emptyHomeLeagueBlocks();
    });
    const picksP = loadTopValuePicksCached(5).catch((error) => {
      console.warn("[landing] value picks load failed", error);
      return [];
    });
    const leagueBlocks = await leagueBlocksP;
    fixturesLeagues = redactPublicFixtureLeagues(toFixturesLeagues(leagueBlocks));

    const [picks, standings] = await Promise.all([
      picksP,
      loadHomeStandingsBlocks(leagueBlocks).catch((error) => {
        console.warn("[landing] standings load failed", error);
        return emptyHomeStandingsBlocks();
      }),
    ]);
    valuePicks = redactPublicValueTeaser(picks);
    standingsBlocks = standings;
  } catch (error) {
    console.warn("[landing] load failed", error);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <MarketingHero />

      <section className="mt-12 sm:mt-14">
        <Suspense fallback={<HomeLiveScoresFallback />}>
          <HomeLiveScoresSection variant="marketing" />
        </Suspense>
      </section>

      <section className="mt-14">
        <HomeLeagueFixturesPanel leagues={fixturesLeagues} variant="marketing" />
      </section>

      <section className="mt-14">
        <HomeLeagueStandingsPanel leagues={standingsBlocks} variant="marketing" />
      </section>

      <section className="mt-14">
        <MarketingValueTeaser picks={valuePicks} />
      </section>

      <section className="mt-14 rounded-3xl border border-glass-border bg-surface/40 px-5 py-8 sm:px-8">
        <h2 className="text-xl font-bold text-foreground sm:text-2xl">
          Research tools, guides, and model notes
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Public pages explain the maths before beta access. Use the free expected goals calculator,
          read how xG becomes match probabilities, and inspect methodology, sources, and reliability.
          After beta, finishing setup starts a 14-day Oracle trial. Then choose Pulse, Edge, or Oracle.
          Annual plans renew each year.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/tools/poisson-xg"
            className="rounded-full bg-slate-950 px-5 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
          >
            Expected goals calculator
          </Link>
          <Link
            href="/guides/expected-goals"
            className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
          >
            Expected goals guide
          </Link>
          <Link
            href="/features"
            className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
          >
            Features
          </Link>
          <Link
            href="/methodology"
            className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
          >
            Methodology
          </Link>
          <Link
            href="/performance"
            className="rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold"
          >
            Performance
          </Link>
        </div>
      </section>

      <p className="mt-14 text-center text-xs leading-relaxed text-slate-400 dark:text-slate-500">
        Estimates for entertainment and research only. Not betting or financial advice. 18+. See{" "}
        <Link
          href="/disclaimer"
          className="underline underline-offset-2 hover:text-slate-500 dark:hover:text-slate-400"
        >
          disclaimer
        </Link>
        .
      </p>
    </div>
  );
}
