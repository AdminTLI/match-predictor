import type { Metadata } from "next";
import { Suspense } from "react";
import { MarketingHero } from "@/components/marketing/MarketingHero";
import { MarketingValueTeaser } from "@/components/marketing/MarketingValueTeaser";
import { HomeLeagueFixturesPanel } from "@/components/glpm/HomeLeagueFixturesPanel";
import {
  HomeLiveScoresFallback,
  HomeLiveScoresSection,
} from "@/components/glpm/HomeLiveScoresSection";
import { loadTopPlatformValuePicks } from "@/lib/benchmark/top-value-picks";
import {
  emptyHomeLeagueBlocks,
  loadHomeLeagueBlocks,
  toFixturesLeagues,
} from "@/lib/glpm/home-league-blocks";
import { buildMarketingMetadata } from "@/lib/marketing/site";
import Link from "next/link";

export const metadata: Metadata = buildMarketingMetadata({
  title: "Live scores - Fixtures and ML value opportunities",
  description:
    "BeyondxG uses advanced xG modelling and statistical analysis to evaluate team performance, predict match outcomes, calculate fair odds and identify potential value opportunities across football leagues.",
  path: "/",
});

/** Live scores and fixtures use request-time data; do not prerender a stale board. */
export const dynamic = "force-dynamic";

export default async function LandingPage() {
  let fixturesLeagues = toFixturesLeagues(emptyHomeLeagueBlocks());
  let valuePicks: Awaited<ReturnType<typeof loadTopPlatformValuePicks>> = [];

  try {
    const [leagueBlocks, picks] = await Promise.all([
      loadHomeLeagueBlocks().catch((error) => {
        console.warn("[landing] league blocks load failed", error);
        return emptyHomeLeagueBlocks();
      }),
      loadTopPlatformValuePicks(5).catch((error) => {
        console.warn("[landing] value picks load failed", error);
        return [];
      }),
    ]);
    fixturesLeagues = toFixturesLeagues(leagueBlocks);
    valuePicks = picks;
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
        <MarketingValueTeaser picks={valuePicks} />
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
