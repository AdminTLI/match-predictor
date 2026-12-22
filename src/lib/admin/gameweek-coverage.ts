import { adminServiceClient } from "@/lib/admin/db";
import {
  DEFAULT_GLPM_SEASON_IDS_2026_27,
  SM_LEAGUE,
  SM_SEASON_2026_27,
} from "@/lib/sportmonks/constants";
import { GLPM_LEAGUE_META } from "@/lib/glpm/live-scores/league-meta";
import { fetchAllRows } from "@/lib/nations-league/fetch-all-rows";
import { isProviderXgRow } from "@/lib/glpm/layer1/sportmonks/upsertFixture";

const XG_PASS_BAR = 0.7;

export type GameweekCoverageRow = {
  seasonId: number;
  leagueSmId: number | null;
  leagueName: string;
  gameweek: number;
  fixtures: number;
  finished: number;
  withProviderXg: number;
  providerXgPct: number | null;
  withEvents: number;
  eventsPct: number | null;
  withFeatures: number;
  featuresPct: number | null;
  withPayload: number;
  payloadPct: number | null;
};

export type LeagueXgCompleteness = {
  seasonId: number;
  leagueSmId: number | null;
  leagueName: string;
  finished: number;
  withProviderXg: number;
  providerXgPct: number | null;
  passBar: number;
  passes: boolean;
};

export type FreshnessIssue = {
  matchSmId: number;
  seasonId: number | null;
  leagueSmId: number | null;
  leagueName: string;
  kickoffAt: string | null;
  homeTeam: string | null;
  awayTeam: string | null;
  missingProviderXg: boolean;
  missingEvents: boolean;
};

export type GameweekCoveragePayload = {
  generatedAt: string;
  seasons: Array<{
    seasonId: number;
    leagueSmId: number | null;
    leagueName: string;
  }>;
  rows: GameweekCoverageRow[];
  xgByLeague: LeagueXgCompleteness[];
  freshness: FreshnessIssue[];
};

const SEASON_TO_LEAGUE: Record<number, number> = {
  [SM_SEASON_2026_27.PREMIER_LEAGUE]: SM_LEAGUE.PREMIER_LEAGUE,
  [SM_SEASON_2026_27.EREDIVISIE]: SM_LEAGUE.EREDIVISIE,
  [SM_SEASON_2026_27.CHAMPIONSHIP]: SM_LEAGUE.CHAMPIONSHIP,
  [SM_SEASON_2026_27.SERIE_A]: SM_LEAGUE.SERIE_A,
  [SM_SEASON_2026_27.BUNDESLIGA]: SM_LEAGUE.BUNDESLIGA,
  [SM_SEASON_2026_27.LA_LIGA]: SM_LEAGUE.LA_LIGA,
  [SM_SEASON_2026_27.EERSTE_DIVISIE]: SM_LEAGUE.EERSTE_DIVISIE,
  [SM_SEASON_2026_27.EKSTRAKLASA]: SM_LEAGUE.EKSTRAKLASA,
};

function leagueName(leagueSmId: number | null): string {
  if (leagueSmId == null) return "Unknown";
  return GLPM_LEAGUE_META[leagueSmId]?.name ?? `League ${leagueSmId}`;
}

function pct(num: number, den: number): number | null {
  if (den <= 0) return null;
  return num / den;
}

export async function loadGameweekCoverage(options?: {
  seasonId?: number | null;
}): Promise<GameweekCoveragePayload> {
  const client = adminServiceClient();
  if (!client) throw new Error("Database is not configured.");

  const seasonFilter =
    options?.seasonId != null && Number.isFinite(options.seasonId)
      ? [options.seasonId]
      : DEFAULT_GLPM_SEASON_IDS_2026_27;

  type MatchRow = {
    sm_id: number;
    season_id: number | null;
    league_sm_id: number | null;
    gameweek: number | null;
    home_score: number | null;
    away_score: number | null;
    kickoff_at: string | null;
    home_team_sm_id: number | null;
    away_team_sm_id: number | null;
    status: string | null;
  };

  // One query per season: each GLPM season is <1000 fixtures, so we avoid the
  // PostgREST 1000-row cap that previously dropped whole leagues.
  const matchSelect =
    "sm_id,season_id,league_sm_id,gameweek,home_score,away_score,kickoff_at,home_team_sm_id,away_team_sm_id,status";
  const matchChunks = await Promise.all(
    seasonFilter.map((seasonId) =>
      fetchAllRows<MatchRow>({
        supabase: client,
        table: "glpm_matches",
        select: matchSelect,
        filter: (q) => q.eq("season_id", seasonId).order("sm_id", { ascending: true }),
      })
    )
  );
  const matchRows = matchChunks.flat();
  const matchIds = matchRows.map((m) => m.sm_id);
  const teamIds = [
    ...new Set(
      matchRows.flatMap((m) =>
        [m.home_team_sm_id, m.away_team_sm_id].filter(
          (id): id is number => id != null
        )
      )
    ),
  ];

  const teamNameById = new Map<number, string>();
  for (let i = 0; i < teamIds.length; i += 200) {
    const chunk = teamIds.slice(i, i + 200);
    if (!chunk.length) continue;
    const { data: teams, error: teamErr } = await client
      .from("glpm_teams")
      .select("sm_id,name")
      .in("sm_id", chunk);
    if (teamErr) throw new Error(teamErr.message);
    for (const t of (teams ?? []) as Array<{ sm_id: number; name: string }>) {
      teamNameById.set(t.sm_id, t.name);
    }
  }

  const providerXg = new Set<number>();
  const withEvents = new Set<number>();
  const withFeatures = new Set<number>();
  const withPayload = new Set<number>();

  // Chunk to avoid oversized .in() filters
  const chunkSize = 200;
  for (let i = 0; i < matchIds.length; i += chunkSize) {
    const chunk = matchIds.slice(i, i + chunkSize);
    if (!chunk.length) continue;
    const entityKeys = chunk.map(String);

    const [statsRes, eventRows, featuresRes, payloadRes] = await Promise.all([
      client
        .from("glpm_match_team_stats")
        .select("match_sm_id,xg_source,payload,is_home")
        .in("match_sm_id", chunk),
      // Many events per fixture; paginate or PostgREST's 1000-row cap
      // undercounts whole leagues (dashboard was showing ~30% Events).
      fetchAllRows<{ match_sm_id: number }>({
        supabase: client,
        table: "glpm_match_events",
        select: "match_sm_id",
        filter: (q) => q.in("match_sm_id", chunk),
      }),
      client
        .from("glpm_match_team_features")
        .select("match_sm_id")
        .in("match_sm_id", chunk),
      client
        .from("glpm_provider_payloads")
        .select("entity_key")
        .eq("entity_type", "match")
        .in("entity_key", entityKeys),
    ]);

    if (statsRes.error) throw new Error(statsRes.error.message);
    if (featuresRes.error) throw new Error(featuresRes.error.message);
    // Both team rows must be real xG (SportMonks, Understat, Wyscout,
    // xGscore, or FootyStats HTML). One-sided fill does not count.
    const providerByMatch = new Map<number, number>();
    for (const row of (statsRes.data ?? []) as Array<{
      match_sm_id: number;
      xg_source: string | null;
      payload: unknown;
    }>) {
      if (isProviderXgRow(row)) {
        providerByMatch.set(
          row.match_sm_id,
          (providerByMatch.get(row.match_sm_id) ?? 0) + 1
        );
      }
    }
    for (const [matchId, n] of providerByMatch) {
      if (n >= 2) providerXg.add(matchId);
    }
    for (const row of eventRows) {
      withEvents.add(row.match_sm_id);
    }
    for (const row of (featuresRes.data ?? []) as Array<{
      match_sm_id: number;
    }>) {
      withFeatures.add(row.match_sm_id);
    }
    if (!payloadRes.error) {
      for (const row of (payloadRes.data ?? []) as Array<{
        entity_key: string;
      }>) {
        const id = Number(row.entity_key);
        if (Number.isFinite(id)) withPayload.add(id);
      }
    }
  }

  type Acc = {
    seasonId: number;
    leagueSmId: number | null;
    gameweek: number;
    fixtures: number;
    finished: number;
    withProviderXg: number;
    withEvents: number;
    withFeatures: number;
    withPayload: number;
  };

  const byGw = new Map<string, Acc>();
  const byLeagueFinished = new Map<
    string,
    {
      seasonId: number;
      leagueSmId: number | null;
      finished: number;
      withProviderXg: number;
    }
  >();

  const freshness: FreshnessIssue[] = [];
  const now = Date.now();

  for (const m of matchRows) {
    if (m.season_id == null || m.gameweek == null) continue;
    const leagueSmId =
      m.league_sm_id ?? SEASON_TO_LEAGUE[m.season_id] ?? null;
    const finished = m.home_score != null && m.away_score != null;
    const key = `${m.season_id}:${m.gameweek}`;
    const acc =
      byGw.get(key) ??
      ({
        seasonId: m.season_id,
        leagueSmId,
        gameweek: m.gameweek,
        fixtures: 0,
        finished: 0,
        withProviderXg: 0,
        withEvents: 0,
        withFeatures: 0,
        withPayload: 0,
      } satisfies Acc);
    acc.fixtures += 1;
    if (finished) {
      acc.finished += 1;
      if (providerXg.has(m.sm_id)) acc.withProviderXg += 1;
      if (withEvents.has(m.sm_id)) acc.withEvents += 1;
      if (withFeatures.has(m.sm_id)) acc.withFeatures += 1;
      if (withPayload.has(m.sm_id)) acc.withPayload += 1;
    }
    byGw.set(key, acc);

    if (finished) {
      const lk = `${m.season_id}:${leagueSmId ?? "x"}`;
      const leagueAcc = byLeagueFinished.get(lk) ?? {
        seasonId: m.season_id,
        leagueSmId,
        finished: 0,
        withProviderXg: 0,
      };
      leagueAcc.finished += 1;
      if (providerXg.has(m.sm_id)) leagueAcc.withProviderXg += 1;
      byLeagueFinished.set(lk, leagueAcc);
    } else {
      const kickMs = m.kickoff_at ? Date.parse(m.kickoff_at) : NaN;
      const pastKickoff = Number.isFinite(kickMs) && kickMs < now;
      const missingProviderXg = !providerXg.has(m.sm_id);
      const missingEvents = !withEvents.has(m.sm_id);
      if (pastKickoff && (missingProviderXg || missingEvents)) {
        freshness.push({
          matchSmId: m.sm_id,
          seasonId: m.season_id,
          leagueSmId,
          leagueName: leagueName(leagueSmId),
          kickoffAt: m.kickoff_at,
          homeTeam:
            m.home_team_sm_id != null
              ? (teamNameById.get(m.home_team_sm_id) ?? null)
              : null,
          awayTeam:
            m.away_team_sm_id != null
              ? (teamNameById.get(m.away_team_sm_id) ?? null)
              : null,
          missingProviderXg,
          missingEvents,
        });
      }
    }
  }

  freshness.sort((a, b) =>
    String(a.kickoffAt ?? "").localeCompare(String(b.kickoffAt ?? ""))
  );

  const rows: GameweekCoverageRow[] = [...byGw.values()]
    .sort((a, b) =>
      a.seasonId !== b.seasonId
        ? a.seasonId - b.seasonId
        : a.gameweek - b.gameweek
    )
    .map((acc) => ({
      seasonId: acc.seasonId,
      leagueSmId: acc.leagueSmId,
      leagueName: leagueName(acc.leagueSmId),
      gameweek: acc.gameweek,
      fixtures: acc.fixtures,
      finished: acc.finished,
      withProviderXg: acc.withProviderXg,
      providerXgPct: pct(acc.withProviderXg, acc.finished),
      withEvents: acc.withEvents,
      eventsPct: pct(acc.withEvents, acc.finished),
      withFeatures: acc.withFeatures,
      featuresPct: pct(acc.withFeatures, acc.finished),
      withPayload: acc.withPayload,
      payloadPct: pct(acc.withPayload, acc.finished),
    }));

  const xgByLeague: LeagueXgCompleteness[] = [...byLeagueFinished.values()]
    .map((acc) => {
      const providerXgPct = pct(acc.withProviderXg, acc.finished);
      return {
        seasonId: acc.seasonId,
        leagueSmId: acc.leagueSmId,
        leagueName: leagueName(acc.leagueSmId),
        finished: acc.finished,
        withProviderXg: acc.withProviderXg,
        providerXgPct,
        passBar: XG_PASS_BAR,
        passes: (providerXgPct ?? 0) >= XG_PASS_BAR,
      };
    })
    .sort((a, b) => a.leagueName.localeCompare(b.leagueName));

  const seasons = seasonFilter.map((seasonId) => {
    const leagueSmId = SEASON_TO_LEAGUE[seasonId] ?? null;
    return {
      seasonId,
      leagueSmId,
      leagueName: leagueName(leagueSmId),
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    seasons,
    rows,
    xgByLeague,
    freshness: freshness.slice(0, 40),
  };
}
