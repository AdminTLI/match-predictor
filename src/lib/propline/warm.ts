/**
 * Warm PropLine Toto + Pinnacle odds for GLPM leagues (budgeted cron).
 * One request per league includes both books (~35 credits/day across 5 slots × 7 leagues).
 * Toto is preferred for core markets; Pinnacle fills AH/EH/DC, and supplies the
 * full core map when Toto is empty for a sport (Eerste Divisie).
 * Ekstraklasa has no PropLine sport key - odds come from HTML upload.
 */

import { tryCreateServiceClient } from "@/lib/supabase";
import {
  PROPLINE_LOOKAHEAD_HOURS,
  PROPLINE_SPORT_BY_LEAGUE_SM_ID,
  isProplineWarmHour,
  leagueSmIdForProplineSport,
} from "@/lib/propline/config";
import { hasProplineApiKey } from "@/lib/propline/client";
import { loadProplineLeagueBoardOdds } from "@/lib/propline/get-match-odds";
import {
  archiveProplineLeagueEvents,
  type MatchNameRow,
} from "@/lib/propline/snapshots";
import { DEFAULT_GLPM_SEASON_IDS_2026_27 } from "@/lib/sportmonks/constants";
import { isNonPlayableFixture } from "@/lib/glpm/sportmonks/fixtureSchedule";

/** Cover a full 8-league week of open fixtures when matching PropLine events. */
const PROPLINE_WARM_MATCH_LIMIT = 80;

async function loadOpenMatchNames(
  leagueSmId: number
): Promise<MatchNameRow[]> {
  const supabase = tryCreateServiceClient();
  if (!supabase) return [];

  const now = new Date();
  const to = new Date(now.getTime() + PROPLINE_LOOKAHEAD_HOURS * 3_600_000);

  const { data: matchRows } = await supabase
    .from("glpm_matches")
    .select(
      "sm_id,home_team_sm_id,away_team_sm_id,kickoff_at,match_date,league_sm_id,season_id,status,state_id"
    )
    .eq("league_sm_id", leagueSmId)
    .in("season_id", DEFAULT_GLPM_SEASON_IDS_2026_27)
    .or("home_score.is.null,away_score.is.null")
    .gte("kickoff_at", now.toISOString())
    .lte("kickoff_at", to.toISOString())
    .limit(PROPLINE_WARM_MATCH_LIMIT);

  const matches = (matchRows ?? []).filter(
    (m) =>
      !isNonPlayableFixture({
        id: m.sm_id,
        stateId: m.state_id,
        stateName: m.status,
      })
  );
  if (!matches.length) return [];

  const teamIds = [
    ...new Set(
      matches.flatMap((m) => [m.home_team_sm_id, m.away_team_sm_id])
    ),
  ];
  const { data: teams } = await supabase
    .from("glpm_teams")
    .select("sm_id,name")
    .in("sm_id", teamIds);

  const nameById = new Map<number, string>();
  for (const t of teams ?? []) {
    nameById.set(t.sm_id, t.name);
  }

  const rows: MatchNameRow[] = [];
  for (const m of matches) {
    const home = nameById.get(m.home_team_sm_id);
    const away = nameById.get(m.away_team_sm_id);
    if (!home || !away) continue;
    rows.push({
      sm_id: m.sm_id,
      home_name: home,
      away_name: away,
      kickoff_at: m.kickoff_at ?? null,
    });
  }
  return rows;
}

export type ProplineWarmLeagueResult = {
  sportKey: string;
  leagueSmId: number;
  eventCount: number;
  fromCache: boolean;
  archivedRows: number;
  matchedMatches: number;
  requestsRemaining: number | null;
  error?: string;
};

export type ProplineWarmResult = {
  ok: boolean;
  skipped: boolean;
  reason?: string;
  utcHour: number;
  creditsSpent: number;
  leagues: ProplineWarmLeagueResult[];
};

/**
 * Run one warm wave for all PropLine-mapped leagues (or a single sportKey).
 * Callers should gate on warm-hour unless force=true.
 * Pass refresh=true (with force) to bypass api_cache and refetch PropLine.
 */
export async function runProplineTotoWarm(opts?: {
  force?: boolean;
  refresh?: boolean;
  sportKey?: string;
}): Promise<ProplineWarmResult> {
  const utcHour = new Date().getUTCHours();
  if (!opts?.force && !isProplineWarmHour(utcHour)) {
    return {
      ok: true,
      skipped: true,
      reason: `Outside warm hours (UTC ${utcHour}); slots are 06/10/14/17/20`,
      utcHour,
      creditsSpent: 0,
      leagues: [],
    };
  }

  if (!hasProplineApiKey()) {
    return {
      ok: false,
      skipped: false,
      reason: "PROPLINE_API_KEY is not set",
      utcHour,
      creditsSpent: 0,
      leagues: [],
    };
  }

  const entries = Object.entries(PROPLINE_SPORT_BY_LEAGUE_SM_ID).filter(
    ([, sportKey]) => !opts?.sportKey || sportKey === opts.sportKey
  );

  const leagues: ProplineWarmLeagueResult[] = [];
  let creditsSpent = 0;
  const bypassCache = opts?.refresh === true;

  for (const [leagueSmIdRaw, sportKey] of entries) {
    const leagueSmId = Number(leagueSmIdRaw);
    try {
      const cached = await loadProplineLeagueBoardOdds(sportKey, {
        bypassCache,
      });

      if (!cached.fromCache) creditsSpent += cached.credits;

      const matches = await loadOpenMatchNames(leagueSmId);
      const archived = await archiveProplineLeagueEvents({
        sportKey,
        events: cached.payload.events,
        leagueSmId: leagueSmIdForProplineSport(sportKey) ?? leagueSmId,
        matches,
      });

      leagues.push({
        sportKey,
        leagueSmId,
        eventCount: cached.payload.events.length,
        fromCache: cached.fromCache,
        archivedRows: archived.inserted,
        matchedMatches: archived.matchedMatches,
        requestsRemaining: cached.payload.requestsRemaining,
        error: archived.error,
      });
    } catch (err) {
      leagues.push({
        sportKey,
        leagueSmId,
        eventCount: 0,
        fromCache: false,
        archivedRows: 0,
        matchedMatches: 0,
        requestsRemaining: null,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const anyError = leagues.some((l) => l.error);

  // After odds land, drop stale board caches, append-only sync qualifying
  // Value Board rows, then refresh home / marketing top-5 teasers.
  try {
    const {
      loadTopValuePicksCached,
      revalidateValueTopPicksCaches,
    } = await import("@/lib/benchmark/top-value-picks");
    const { invalidateValueBoardProcessCache } = await import(
      "@/lib/value-opportunities/board-load-cached"
    );
    invalidateValueBoardProcessCache();

    const { syncPlatformBenchmarkPicks } = await import(
      "@/lib/benchmark/sync-qualifying-picks"
    );
    const sync = await syncPlatformBenchmarkPicks();
    if (sync.errors.length) {
      console.warn(
        "[propline/warm] platform benchmark sync warnings:",
        sync.errors.join("; ")
      );
    }

    // Keep the fresh process board from sync while busting Next page caches.
    revalidateValueTopPicksCaches({ clearProcess: false });
    await loadTopValuePicksCached(5);
  } catch (err) {
    console.warn("[propline/warm] platform benchmark sync failed", err);
  }

  return {
    ok: !anyError,
    skipped: false,
    utcHour,
    creditsSpent,
    leagues,
  };
}
