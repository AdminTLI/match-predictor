/**
 * Warm PropLine Toto + Pinnacle handicap odds for GLPM leagues (budgeted cron).
 * One request per league includes both books (still ~25 credits/day).
 */

import { cachedFetch, TTL } from "@/lib/cache/api-cache";
import { tryCreateServiceClient } from "@/lib/supabase";
import {
  PROPLINE_CACHE_TTL_MS,
  PROPLINE_DAILY_LIMIT,
  PROPLINE_SPORT_BY_LEAGUE_SM_ID,
  isProplineWarmHour,
  leagueSmIdForProplineSport,
} from "@/lib/propline/config";
import {
  fetchProplineBoardLeagueOdds,
  hasProplineApiKey,
} from "@/lib/propline/client";
import {
  archiveProplineLeagueEvents,
  type MatchNameRow,
} from "@/lib/propline/snapshots";
import type { PropLineEvent } from "@/lib/propline/types";
import { DEFAULT_GLPM_SEASON_IDS_2026_27 } from "@/lib/sportmonks/constants";

type CachedLeagueOdds = {
  events: PropLineEvent[];
  fetchedAt: string;
  requestsRemaining: number | null;
};

async function loadOpenMatchNames(
  leagueSmId: number
): Promise<MatchNameRow[]> {
  const supabase = tryCreateServiceClient();
  if (!supabase) return [];

  const now = new Date();
  const to = new Date(now.getTime() + 7 * 24 * 3_600_000);

  const { data: matches } = await supabase
    .from("glpm_matches")
    .select(
      "sm_id,home_team_sm_id,away_team_sm_id,kickoff_at,match_date,league_sm_id,season_id"
    )
    .eq("league_sm_id", leagueSmId)
    .in("season_id", DEFAULT_GLPM_SEASON_IDS_2026_27)
    .or("home_score.is.null,away_score.is.null")
    .gte("kickoff_at", now.toISOString())
    .lte("kickoff_at", to.toISOString())
    .limit(48);

  if (!matches?.length) return [];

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
 * Run one warm wave for all five leagues (or a single sportKey).
 * Callers should gate on warm-hour unless force=true.
 */
export async function runProplineTotoWarm(opts?: {
  force?: boolean;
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

  for (const [leagueSmIdRaw, sportKey] of entries) {
    const leagueSmId = Number(leagueSmIdRaw);
    try {
      const cached = await cachedFetch<CachedLeagueOdds>({
        provider: "propline",
        cacheKey: `propline:board:toto-pinnacle:${sportKey}:v2`,
        ttlMs: PROPLINE_CACHE_TTL_MS || TTL.PROPLINE,
        dailyLimit: PROPLINE_DAILY_LIMIT,
        fetcher: async () => {
          const { data, requestsRemaining } =
            await fetchProplineBoardLeagueOdds(sportKey);
          return {
            events: data,
            fetchedAt: new Date().toISOString(),
            requestsRemaining,
          };
        },
      });

      if (!cached.fromCache) creditsSpent += 1;

      const matches = await loadOpenMatchNames(leagueSmId);
      const archived = await archiveProplineLeagueEvents({
        sportKey,
        events: cached.data.events,
        leagueSmId: leagueSmIdForProplineSport(sportKey) ?? leagueSmId,
        matches,
      });

      leagues.push({
        sportKey,
        leagueSmId,
        eventCount: cached.data.events.length,
        fromCache: cached.fromCache,
        archivedRows: archived.inserted,
        matchedMatches: archived.matchedMatches,
        requestsRemaining: cached.data.requestsRemaining,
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
  return {
    ok: !anyError,
    skipped: false,
    utcHour,
    creditsSpent,
    leagues,
  };
}
