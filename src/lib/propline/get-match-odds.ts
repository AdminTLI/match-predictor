/**
 * Resolve Toto (primary) + Pinnacle handicap (secondary) odds for one fixture.
 * Uses the same PropLine board cache as /value warm cron, then archives into
 * glpm_odds_snapshots so repeat /predict opens cost 0 credits.
 */

import { cachedFetch, TTL } from "@/lib/cache/api-cache";
import { findMatchingEvent } from "@/lib/odds-api/match-teams";
import type {
  MatchOddsResult,
  OddsBookSource,
  SelectedBookOdds,
} from "@/lib/odds-api/types";
import { tryCreateServiceClient } from "@/lib/supabase";
import {
  fetchProplineBoardLeagueOdds,
  hasProplineApiKey,
} from "@/lib/propline/client";
import {
  PROPLINE_CACHE_TTL_MS,
  PROPLINE_DAILY_LIMIT,
  proplineSportForLeagueSmId,
} from "@/lib/propline/config";
import {
  isPinnacleBoardFillRowId,
  mapPropLineEventToPinnacleBoardRows,
  mapPropLineEventToTotoVoRows,
} from "@/lib/propline/map-toto-to-vo";
import {
  archiveProplineLeagueEvents,
  type MatchNameRow,
} from "@/lib/propline/snapshots";
import type { PropLineEvent } from "@/lib/propline/types";

type CachedLeagueOdds = {
  events: PropLineEvent[];
  fetchedAt: string;
  requestsRemaining: number | null;
  requestsUsed: number | null;
};

function emptyResult(
  partial: Partial<MatchOddsResult> & { message: string }
): MatchOddsResult {
  return {
    matched: false,
    sportKey: null,
    eventId: null,
    homeTeam: null,
    awayTeam: null,
    commenceTime: null,
    rows: [],
    bookByRowId: {},
    sourceByRowId: {},
    fromCache: false,
    creditsUsedThisCall: 0,
    requestsRemaining: null,
    requestsUsed: null,
    fetchedAt: null,
    ...partial,
  };
}

/** Shared board cache key with warm cron - one league slate, both books. */
export function proplineBoardCacheKey(sportKey: string): string {
  return `propline:board:toto-pinnacle:${sportKey}:v2`;
}

/**
 * Load Toto + Pinnacle board odds for a sport (api_cache + soft daily limit).
 */
export async function loadProplineLeagueBoardOdds(
  sportKey: string,
  opts?: { bypassCache?: boolean }
): Promise<{
  payload: CachedLeagueOdds;
  fromCache: boolean;
  credits: number;
}> {
  const result = await cachedFetch<CachedLeagueOdds>({
    provider: "propline",
    cacheKey: proplineBoardCacheKey(sportKey),
    ttlMs: PROPLINE_CACHE_TTL_MS || TTL.PROPLINE,
    dailyLimit: PROPLINE_DAILY_LIMIT,
    bypassCache: opts?.bypassCache === true,
    fetcher: async () => {
      const { data, requestsRemaining, requestsUsed } =
        await fetchProplineBoardLeagueOdds(sportKey);
      return {
        events: data,
        fetchedAt: new Date().toISOString(),
        requestsRemaining,
        requestsUsed,
      };
    },
  });

  return {
    payload: result.data,
    fromCache: result.fromCache,
    credits: result.fromCache ? 0 : 1,
  };
}

/**
 * Merge Toto core markets with Pinnacle gap-fill into MatchOddsResult.
 * When Toto is empty, Pinnacle supplies the full core board map.
 */
export function matchOddsResultFromProplineEvent(input: {
  event: PropLineEvent;
  sportKey: string;
  fromCache: boolean;
  creditsUsedThisCall: number;
  requestsRemaining: number | null;
  requestsUsed: number | null;
  fetchedAt: string | null;
}): MatchOddsResult {
  const totoRows = mapPropLineEventToTotoVoRows(input.event);
  const pinRows = mapPropLineEventToPinnacleBoardRows(
    input.event,
    totoRows.length
  );

  const rows: SelectedBookOdds[] = [];
  const bookByRowId: Record<string, string> = {};
  const sourceByRowId: Record<string, OddsBookSource> = {};
  const seen = new Set<string>();

  for (const row of totoRows) {
    if (!Number.isFinite(row.price) || row.price <= 1) continue;
    seen.add(row.rowId);
    rows.push({
      rowId: row.rowId,
      price: row.price,
      source: "toto",
      unibetPreferred: false,
      pinnaclePrice: null,
      unibetPrice: null,
    });
    bookByRowId[row.rowId] = row.price.toFixed(2);
    sourceByRowId[row.rowId] = "toto";
  }

  for (const row of pinRows) {
    if (!isPinnacleBoardFillRowId(row.rowId, totoRows.length)) continue;
    if (seen.has(row.rowId)) continue;
    if (!Number.isFinite(row.price) || row.price <= 1) continue;
    seen.add(row.rowId);
    rows.push({
      rowId: row.rowId,
      price: row.price,
      source: "pinnacle",
      unibetPreferred: false,
      pinnaclePrice: row.price,
      unibetPrice: null,
    });
    bookByRowId[row.rowId] = row.price.toFixed(2);
    sourceByRowId[row.rowId] = "pinnacle";
  }

  if (!rows.length) {
    return emptyResult({
      matched: true,
      sportKey: input.sportKey,
      eventId: input.event.id,
      homeTeam: input.event.home_team,
      awayTeam: input.event.away_team,
      commenceTime: input.event.commence_time,
      fromCache: input.fromCache,
      creditsUsedThisCall: input.creditsUsedThisCall,
      requestsRemaining: input.requestsRemaining,
      requestsUsed: input.requestsUsed,
      fetchedAt: input.fetchedAt,
      message:
        "Matched the fixture but Toto / Pinnacle returned no usable prices yet.",
    });
  }

  return {
    matched: true,
    sportKey: input.sportKey,
    eventId: input.event.id,
    homeTeam: input.event.home_team,
    awayTeam: input.event.away_team,
    commenceTime: input.event.commence_time,
    rows,
    bookByRowId,
    sourceByRowId,
    fromCache: input.fromCache,
    creditsUsedThisCall: input.creditsUsedThisCall,
    requestsRemaining: input.requestsRemaining,
    requestsUsed: input.requestsUsed,
    fetchedAt: input.fetchedAt,
    message: null,
  };
}

async function resolveLeagueSmId(input: {
  leagueSmId?: number | null;
  matchSmId?: number | null;
}): Promise<number | null> {
  if (
    input.leagueSmId != null &&
    Number.isFinite(input.leagueSmId) &&
    input.leagueSmId > 0
  ) {
    return input.leagueSmId;
  }
  if (
    input.matchSmId == null ||
    !Number.isFinite(input.matchSmId) ||
    input.matchSmId <= 0
  ) {
    return null;
  }
  const supabase = tryCreateServiceClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("glpm_matches")
    .select("league_sm_id")
    .eq("sm_id", input.matchSmId)
    .maybeSingle();
  const leagueSmId = data?.league_sm_id;
  return leagueSmId != null && Number.isFinite(leagueSmId) ? leagueSmId : null;
}

export type GetMatchProplineOddsInput = {
  leagueSmId?: number | null;
  homeTeamName: string;
  awayTeamName: string;
  kickoffIso?: string | null;
  matchSmId?: number | null;
};

/**
 * Fetch (or reuse cached) PropLine board odds, archive Toto + Pinnacle into
 * glpm_odds_snapshots, and return VO autofill maps for the matched fixture.
 */
export async function getMatchProplineOdds(
  input: GetMatchProplineOddsInput
): Promise<MatchOddsResult> {
  if (!hasProplineApiKey()) {
    return emptyResult({
      message:
        "Odds auto-fill is offline until PROPLINE_API_KEY is set (prop-line.com).",
    });
  }

  const leagueSmId = await resolveLeagueSmId(input);
  if (leagueSmId == null) {
    return emptyResult({
      message:
        "leagueSmId is required to load Toto / Pinnacle odds for this fixture.",
    });
  }

  const sportKey = proplineSportForLeagueSmId(leagueSmId);
  if (!sportKey) {
    return emptyResult({
      message: "This league is not covered by the PropLine Toto / Pinnacle board.",
    });
  }

  if (!input.homeTeamName?.trim() || !input.awayTeamName?.trim()) {
    return emptyResult({
      message: "home and away team names are required",
    });
  }

  const league = await loadProplineLeagueBoardOdds(sportKey);

  const matchNames: MatchNameRow[] = [
    {
      sm_id:
        input.matchSmId != null &&
        Number.isFinite(input.matchSmId) &&
        input.matchSmId > 0
          ? input.matchSmId
          : 0,
      home_name: input.homeTeamName,
      away_name: input.awayTeamName,
      kickoff_at: input.kickoffIso ?? null,
    },
  ].filter((m) => m.sm_id > 0);

  const match = findMatchingEvent(
    league.payload.events,
    input.homeTeamName,
    input.awayTeamName,
    input.kickoffIso
  );

  // Persist into glpm_odds_snapshots so later /predict and /value reads are
  // DB-only (0 PropLine credits). Fresh pulls archive the full slate; when
  // matchSmId is known we also stamp that fixture for getStoredTotoMatchOdds.
  try {
    if (!league.fromCache) {
      await archiveProplineLeagueEvents({
        sportKey,
        events: league.payload.events,
        leagueSmId,
        matches: matchNames.length ? matchNames : undefined,
      });
    } else if (match && matchNames.length) {
      await archiveProplineLeagueEvents({
        sportKey,
        events: [match.event],
        leagueSmId,
        matches: matchNames,
      });
    }
  } catch {
    // Best-effort persistence; still return live-mapped prices below.
  }

  if (!match) {
    return emptyResult({
      sportKey,
      fromCache: league.fromCache,
      creditsUsedThisCall: league.credits,
      requestsRemaining: league.payload.requestsRemaining,
      requestsUsed: league.payload.requestsUsed,
      fetchedAt: league.payload.fetchedAt,
      message: `No upcoming PropLine fixture matched ${input.homeTeamName} vs ${input.awayTeamName}.`,
    });
  }

  return matchOddsResultFromProplineEvent({
    event: match.event,
    sportKey,
    fromCache: league.fromCache,
    creditsUsedThisCall: league.credits,
    requestsRemaining: league.payload.requestsRemaining,
    requestsUsed: league.payload.requestsUsed,
    fetchedAt: league.payload.fetchedAt,
  });
}
