import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { computeStandings } from "@/lib/glpm/compute-standings";
import { loadFinishedSeasonMatches } from "@/lib/glpm/load-regular-season-matches";
import { resolveCalibratedMatchXg } from "@/lib/glpm/xg-hub-load";

type Client = SupabaseClient<Database>;

export type SeasonProgressPoint = {
  gameweek: number;
  actualRank: number | null;
  xgRank: number | null;
  momentum: number | null;
};

export type TeamSeasonProgress = {
  teamSmId: number;
  teamName: string;
  points: SeasonProgressPoint[];
};

function gameweekOf(match: { gameweek: number | null; kickoff_at: string | null; match_date: string | null }, index: number) {
  if (match.gameweek != null && match.gameweek > 0) return match.gameweek;
  return index + 1;
}

export async function loadSeasonProgress(
  client: Client,
  opts: {
    seasonId: number;
    homeTeamSmId: number;
    awayTeamSmId: number;
  }
): Promise<{ home: TeamSeasonProgress; away: TeamSeasonProgress }> {
  const matches = await loadFinishedSeasonMatches(client, opts.seasonId);
  const ordered = [...matches].sort((a, b) =>
    String(a.kickoff_at ?? a.match_date ?? "").localeCompare(String(b.kickoff_at ?? b.match_date ?? ""))
  );

  const { data: teams } = await client.from("glpm_teams").select("sm_id,name");
  const names = new Map((teams ?? []).map((t) => [t.sm_id, t.name] as const));

  const matchIds = ordered.map((m) => m.sm_id);
  const xgByMatch = new Map<number, { home: number | null; away: number | null }>();
  if (matchIds.length) {
    const stats: Array<{
      match_sm_id: number;
      team_sm_id: number;
      xg: number | null;
      xg_source: string | null;
      payload: unknown;
      shots: number | null;
      shots_on_target: number | null;
      big_chances: number | null;
    }> = [];
    for (let i = 0; i < matchIds.length; i += 100) {
      const { data } = await client
        .from("glpm_match_team_stats")
        .select("match_sm_id,team_sm_id,xg,xg_source,payload,shots,shots_on_target,big_chances")
        .in("match_sm_id", matchIds.slice(i, i + 100));
      stats.push(...((data ?? []) as typeof stats));
    }
    for (const row of stats) {
      const cur = xgByMatch.get(row.match_sm_id) ?? { home: null, away: null };
      const match = ordered.find((m) => m.sm_id === row.match_sm_id);
      if (!match) continue;
      const xg = resolveCalibratedMatchXg(row as never);
      if (row.team_sm_id === match.home_team_sm_id) cur.home = xg;
      if (row.team_sm_id === match.away_team_sm_id) cur.away = xg;
      xgByMatch.set(row.match_sm_id, cur);
    }
  }

  const seeds = [...new Set(ordered.flatMap((m) => [m.home_team_sm_id, m.away_team_sm_id]))].map(
    (id) => ({ teamSmId: id, teamName: names.get(id) ?? `Team ${id}` })
  );

  const gwOrder: number[] = [];
  const byGw = new Map<number, typeof ordered>();
  ordered.forEach((match, index) => {
    const gw = gameweekOf(match, index);
    if (!byGw.has(gw)) {
      byGw.set(gw, []);
      gwOrder.push(gw);
    }
    byGw.get(gw)!.push(match);
  });

  const homePoints: SeasonProgressPoint[] = [];
  const awayPoints: SeasonProgressPoint[] = [];
  const played: typeof ordered = [];
  const xgSeries = new Map<number, number[]>();

  for (const gw of gwOrder) {
    played.push(...(byGw.get(gw) ?? []));
    const standingRows = computeStandings(
      played
        .filter((m) => m.home_score != null && m.away_score != null)
        .map((m) => ({
          homeTeamSmId: m.home_team_sm_id,
          awayTeamSmId: m.away_team_sm_id,
          homeScore: Number(m.home_score),
          awayScore: Number(m.away_score),
          sortKey: m.kickoff_at ?? m.match_date ?? "",
        })),
      seeds
    );
    const xgTotals = new Map<number, { xgf: number; xga: number }>();
    for (const seed of seeds) xgTotals.set(seed.teamSmId, { xgf: 0, xga: 0 });
    for (const match of played) {
      const xg = xgByMatch.get(match.sm_id);
      if (!xg) continue;
      if (xg.home != null) {
        const home = xgTotals.get(match.home_team_sm_id)!;
        home.xgf += xg.home;
        if (xg.away != null) home.xga += xg.away;
      }
      if (xg.away != null) {
        const away = xgTotals.get(match.away_team_sm_id)!;
        away.xgf += xg.away;
        if (xg.home != null) away.xga += xg.home;
      }
    }
    const xgRanked = [...xgTotals.entries()]
      .map(([teamSmId, tot]) => ({
        teamSmId,
        score: tot.xgf - tot.xga,
        xgf: tot.xgf,
        name: names.get(teamSmId) ?? `Team ${teamSmId}`,
      }))
      .sort((a, b) => b.score - a.score || b.xgf - a.xgf || a.name.localeCompare(b.name));
    const xgRank = new Map(xgRanked.map((row, i) => [row.teamSmId, i + 1] as const));

    for (const match of byGw.get(gw) ?? []) {
      const xg = xgByMatch.get(match.sm_id);
      if (!xg) continue;
      if (xg.home != null && xg.away != null) {
        const homeList = xgSeries.get(match.home_team_sm_id) ?? [];
        homeList.push(xg.home - xg.away);
        xgSeries.set(match.home_team_sm_id, homeList);
        const awayList = xgSeries.get(match.away_team_sm_id) ?? [];
        awayList.push(xg.away - xg.home);
        xgSeries.set(match.away_team_sm_id, awayList);
      }
    }

    const momentum = (teamId: number) => {
      const list = xgSeries.get(teamId) ?? [];
      if (list.length < 1) return null;
      const window = list.slice(-5);
      return Math.round((window.reduce((a, b) => a + b, 0) / window.length) * 100) / 100;
    };

    homePoints.push({
      gameweek: gw,
      actualRank: standingRows.find((r) => r.teamSmId === opts.homeTeamSmId)?.rank ?? null,
      xgRank: xgRank.get(opts.homeTeamSmId) ?? null,
      momentum: momentum(opts.homeTeamSmId),
    });
    awayPoints.push({
      gameweek: gw,
      actualRank: standingRows.find((r) => r.teamSmId === opts.awayTeamSmId)?.rank ?? null,
      xgRank: xgRank.get(opts.awayTeamSmId) ?? null,
      momentum: momentum(opts.awayTeamSmId),
    });
  }

  return {
    home: {
      teamSmId: opts.homeTeamSmId,
      teamName: names.get(opts.homeTeamSmId) ?? `Team ${opts.homeTeamSmId}`,
      points: homePoints,
    },
    away: {
      teamSmId: opts.awayTeamSmId,
      teamName: names.get(opts.awayTeamSmId) ?? `Team ${opts.awayTeamSmId}`,
      points: awayPoints,
    },
  };
}

export async function loadTeamSeasonProgress(
  client: Client,
  opts: { seasonId: number; teamSmId: number }
): Promise<TeamSeasonProgress> {
  const pair = await loadSeasonProgress(client, {
    seasonId: opts.seasonId,
    homeTeamSmId: opts.teamSmId,
    awayTeamSmId: opts.teamSmId,
  });
  return pair.home;
}
