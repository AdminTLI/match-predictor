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
import { BRAND_HERO_EYEBROW, BRAND_HERO_SUBTITLE, BRAND_NAME } from "@/lib/brand";
import { loadGlpmHubCatalogCached } from "@/lib/glpm/hub-catalog";
import { loadGlpmHubPayloadCached } from "@/lib/glpm/hub-load-cached";
import type { GlpmHubPayload } from "@/lib/glpm/hub-load";
import { refreshGlpmHomeHubPacks } from "@/lib/glpm/home-hub-refresh";
import {
  isGlpmHomeHubStale,
  loadGlpmHomeHubSnapshot,
} from "@/lib/glpm/home-hub-snapshot";
import {
  loadGlpmStandingsForCompetition,
  type GlpmLeagueStandings,
} from "@/lib/glpm/load-standings";
import { pickFixtureSeasonId } from "@/lib/glpm/season-ready";

/** Live scores use request-time kickoff windows; do not prerender a stale board. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Home | ${BRAND_NAME}`,
};

const TARGET_LEAGUES = [
  "Premier League",
  "Eredivisie",
  "Serie A",
  "Bundesliga",
  "Championship",
  "La Liga",
  "Eerste Divisie",
  "Ekstraklasa",
] as const;

/** Enough open fixtures to cover a full upcoming week on a 24-team Championship slate. */
const HOME_UPCOMING_LIMIT = 48;

type HomeLeagueBlock = {
  leagueName: string;
  payload: GlpmHubPayload | null;
};

function getClient() {
  return tryCreateServiceClient() ?? createServerClient();
}

let homePackRebuildScheduled = false;

function scheduleHomePackRebuildIfNeeded(staleOrMissing: boolean): void {
  if (!staleOrMissing || homePackRebuildScheduled) return;
  homePackRebuildScheduled = true;
  void refreshGlpmHomeHubPacks().catch((err) => {
    console.warn("[home] background hub pack rebuild failed", err);
  });
}

async function loadLeagueBlocks(): Promise<HomeLeagueBlock[]> {
  const client = getClient();
  const catalog = await loadGlpmHubCatalogCached();
  let anyStaleOrMissing = false;

  const blocks = await Promise.all(
    TARGET_LEAGUES.map(async (name) => {
      const competition = catalog.competitionList.find(
        (item) => item.name.toLowerCase() === name.toLowerCase()
      );
      if (!competition) {
        return { leagueName: name, payload: null };
      }

      const fixtureSeasonId = pickFixtureSeasonId(
        catalog.seasonList,
        catalog.readiness,
        competition.smId
      );

      let payload: GlpmHubPayload | null = null;

      if (fixtureSeasonId != null) {
        const snap = await loadGlpmHomeHubSnapshot(client, {
          competitionSmId: competition.smId,
          seasonSmId: fixtureSeasonId,
          kind: "fixtures",
        });
        if (snap?.payload) {
          payload = snap.payload;
          if (isGlpmHomeHubStale(snap.computed_at)) anyStaleOrMissing = true;
        } else {
          anyStaleOrMissing = true;
        }
      }

      // Cold start / missing pack: fall back to live cached hub (stored preds).
      if (!payload && fixtureSeasonId != null) {
        payload = await loadGlpmHubPayloadCached({
          competitionId: competition.smId,
          seasonId: fixtureSeasonId,
          preferFixtures: true,
          upcomingLimit: HOME_UPCOMING_LIMIT,
          includeWeather: true,
          includeRecent: false,
          preferStoredPredictions: true,
        });
      }

      return {
        leagueName: name,
        payload,
      };
    })
  );

  scheduleHomePackRebuildIfNeeded(anyStaleOrMissing);
  return blocks;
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

const EMPTY_LEAGUE_BLOCKS: HomeLeagueBlock[] = TARGET_LEAGUES.map((name) => ({
  leagueName: name,
  payload: null,
}));

const EMPTY_STANDINGS_BLOCKS: GlpmLeagueStandings[] = TARGET_LEAGUES.map((name) => ({
  leagueName: name,
  competitionId: null,
  seasonId: null,
  seasonName: null,
  rows: [],
}));

export default async function HomePage() {
  let leagueBlocks: HomeLeagueBlock[] = EMPTY_LEAGUE_BLOCKS;
  let standingsBlocks: GlpmLeagueStandings[] = EMPTY_STANDINGS_BLOCKS;

  try {
    const client = getClient();
    // Live scores load in a separate Suspense child so their await graph does
    // not merge with hub (Next.js visitAsyncNode stack overflows).
    try {
      leagueBlocks = await loadLeagueBlocks();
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

  const fixturesLeagues = leagueBlocks.map((block) => ({
    leagueName: block.leagueName,
    competitionId: block.payload?.competition?.smId ?? null,
    seasonId: block.payload?.season?.smId ?? null,
    matches: block.payload?.upcoming ?? [],
  }));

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
