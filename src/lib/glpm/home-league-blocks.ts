import { createServerClient, tryCreateServiceClient } from "@/lib/supabase";
import { loadGlpmHubCatalogCached } from "@/lib/glpm/hub-catalog";
import { loadGlpmHubPayloadCached } from "@/lib/glpm/hub-load-cached";
import type { GlpmHubPayload } from "@/lib/glpm/hub-load";
import { refreshGlpmHomeHubPacks } from "@/lib/glpm/home-hub-refresh";
import {
  isGlpmHomeHubStale,
  loadGlpmHomeHubSnapshot,
} from "@/lib/glpm/home-hub-snapshot";
import { pickFixtureSeasonId } from "@/lib/glpm/season-ready";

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
    matches: block.payload?.upcoming ?? [],
  }));
}
