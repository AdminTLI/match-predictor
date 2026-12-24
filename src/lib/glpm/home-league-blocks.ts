import { createServerClient, tryCreateServiceClient } from "@/lib/supabase";
import { loadGlpmHubCatalogCached } from "@/lib/glpm/hub-catalog";
import { loadGlpmHubPayloadCached } from "@/lib/glpm/hub-load-cached";
import type { GlpmHubPayload } from "@/lib/glpm/hub-load";
import { refreshGlpmHomeHubPacks } from "@/lib/glpm/home-hub-refresh";
import {
  isGlpmHomeHubStale,
  loadGlpmHomeHubSnapshot,
} from "@/lib/glpm/home-hub-snapshot";
import { isUpcomingFixture } from "@/lib/glpm/home-fixtures-window";
import { pickFixtureSeasonId } from "@/lib/glpm/season-ready";
import { overlayHomeUpcomingWithLatestCx } from "@/lib/glpm/latest-cx-markets";
import {
  loadGlpmStandingsForCompetition,
  type GlpmLeagueStandings,
} from "@/lib/glpm/load-standings";

export const HOME_TARGET_LEAGUES = [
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
export const HOME_UPCOMING_LIMIT = 48;

export type HomeLeagueBlock = {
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

export async function loadHomeLeagueBlocks(
  leagueNames: readonly string[] = HOME_TARGET_LEAGUES
): Promise<HomeLeagueBlock[]> {
  const client = getClient();
  const catalog = await loadGlpmHubCatalogCached();
  let anyStaleOrMissing = false;

  const blocks = await Promise.all(
    leagueNames.map(async (name) => {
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

      if (payload?.upcoming?.length) {
        payload = {
          ...payload,
          upcoming: await overlayHomeUpcomingWithLatestCx(
            client,
            payload.upcoming
          ),
        };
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

export function emptyHomeLeagueBlocks(
  leagueNames: readonly string[] = HOME_TARGET_LEAGUES
): HomeLeagueBlock[] {
  return leagueNames.map((name) => ({
    leagueName: name,
    payload: null,
  }));
}

export function toFixturesLeagues(leagueBlocks: HomeLeagueBlock[]) {
  return leagueBlocks.map((block) => ({
    leagueName: block.leagueName,
    competitionId: block.payload?.competition?.smId ?? null,
    seasonId: block.payload?.season?.smId ?? null,
    matches: (block.payload?.upcoming ?? []).filter((m) => isUpcomingFixture(m)),
  }));
}

export function emptyHomeStandingsBlocks(
  leagueNames: readonly string[] = HOME_TARGET_LEAGUES
): GlpmLeagueStandings[] {
  return leagueNames.map((name) => ({
    leagueName: name,
    competitionId: null,
    seasonId: null,
    seasonName: null,
    rows: [],
  }));
}

export async function loadHomeStandingsBlocks(
  leagueBlocks: HomeLeagueBlock[]
): Promise<GlpmLeagueStandings[]> {
  const client = getClient();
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
