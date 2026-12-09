import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { PlatformBenchmarkCompare } from "@/components/benchmark/PlatformBenchmarkCompare";
import { HomeLeagueFixturesPanel } from "@/components/glpm/HomeLeagueFixturesPanel";
import { HomeLeagueStandingsPanel } from "@/components/glpm/HomeLeagueStandingsPanel";
import {
  HomeLiveScoresFallback,
  HomeLiveScoresSection,
} from "@/components/glpm/HomeLiveScoresSection";
import { PageShell } from "@/components/layout/PageShell";
import { createServerClient, tryCreateServiceClient } from "@/lib/supabase";
import { BRAND_HERO_EYEBROW, BRAND_HERO_SUBTITLE } from "@/lib/brand";
import {
  emptyHomeLeagueBlocks,
  HOME_TARGET_LEAGUES,
  loadHomeLeagueBlocks,
  toFixturesLeagues,
  type HomeLeagueBlock,
} from "@/lib/glpm/home-league-blocks";
import {
  loadGlpmStandingsForCompetition,
  type GlpmLeagueStandings,
} from "@/lib/glpm/load-standings";

/** Live scores use request-time kickoff windows; do not prerender a stale board. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Home",
};

function getClient() {
  return tryCreateServiceClient() ?? createServerClient();
}

async function loadStandingsBlocks(
  client: ReturnType<typeof getClient>,
  leagueBlocks: HomeLeagueBlock[]
): Promise<GlpmLeagueStandings[]> {
  return Promise.all(
    leagueBlocks.map(async (block) => {
      const competitionId = block.payload?.competition?.smId ?? null;
      if (competitionId == null) {
        return {
          leagueName: block.leagueName,
          competitionId: null,
          seasonId: null,
          seasonName: null,
          rows: [],
        };
      }

      const seasons = (block.payload?.seasons ?? []).filter(
        (s) => s.competitionId === competitionId
      );
      // Prefer the upcoming schedule season (e.g. 2026/27) so standings match
      // home fixtures during the off-season transition; fall back to finished.
      const seasonId =
        seasons.find((s) => s.hasUpcomingMatches)?.smId ??
        seasons.find((s) => s.hasFinishedMatches)?.smId ??
        block.payload?.season?.smId ??
        null;

      return loadGlpmStandingsForCompetition(client, {
        competitionId,
        leagueName: block.leagueName,
        seasonId,
      });
    })
  );
}

const EMPTY_STANDINGS_BLOCKS: GlpmLeagueStandings[] = HOME_TARGET_LEAGUES.map((name) => ({
  leagueName: name,
  competitionId: null,
  seasonId: null,
  seasonName: null,
  rows: [],
}));

export default async function HomePage() {
  let leagueBlocks: HomeLeagueBlock[] = emptyHomeLeagueBlocks();
  let standingsBlocks: GlpmLeagueStandings[] = EMPTY_STANDINGS_BLOCKS;

  try {
    const client = getClient();
    // Live scores load in a separate Suspense child so their await graph does
    // not merge with hub (Next.js visitAsyncNode stack overflows).
    try {
      leagueBlocks = await loadHomeLeagueBlocks();
    } catch (error) {
      console.warn("[home] league blocks load failed", error);
    }

    try {
      standingsBlocks = await loadStandingsBlocks(client, leagueBlocks);
    } catch (error) {
      console.warn("[home] standings load failed", error);
    }
  } catch (error) {
    console.warn("[home] load failed", error);
  }

  const fixturesLeagues = toFixturesLeagues(leagueBlocks);

  return (
    <PageShell>
      <section className="space-y-4 pb-8">
        <p className="page-hero-eyebrow type-meta font-bold uppercase text-indigo-600 dark:text-cyan-400">
          {BRAND_HERO_EYEBROW}
        </p>
        <h1>
          <BrandLogo size="hero" />
        </h1>
        <p className="type-body-muted max-w-3xl">{BRAND_HERO_SUBTITLE}</p>
        <div className="flex flex-col gap-2.5 pt-1 min-[400px]:flex-row min-[400px]:flex-wrap">
          <Link
            href="/predict"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-slate-950"
          >
            Go to Predict
          </Link>
          <Link
            href="/league"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-glass-border bg-surface px-5 py-2.5 text-sm font-semibold text-foreground"
          >
            Explore League xG
          </Link>
        </div>
      </section>

      <section className="mt-12">
        <PlatformBenchmarkCompare />
      </section>

      <section className="mt-12">
        <Suspense fallback={<HomeLiveScoresFallback />}>
          <HomeLiveScoresSection />
        </Suspense>
      </section>

      <section className="mt-14">
        <HomeLeagueFixturesPanel leagues={fixturesLeagues} />
      </section>

      <section className="mt-14">
        <HomeLeagueStandingsPanel leagues={standingsBlocks} />
      </section>
    </PageShell>
  );
}
