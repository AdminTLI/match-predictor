import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { loadTeamAvailability } from "@/lib/glpm/availability";
import { loadRegularSeasonMatchIds } from "@/lib/glpm/load-regular-season-matches";
import { DEFAULT_GLPM_LEAGUE_IDS } from "@/lib/sportmonks/constants";
import { createSportmonksClient } from "@/lib/sportmonks/client";
import { aggregateVsStyleLift } from "@/lib/glpm-cx/vs-style";

type Client = SupabaseClient<Database>;

export async function loadTeamIdentity(
  client: Client,
  opts: { teamSmId: number; seasonId?: number | null; competitionId?: number | null }
) {
  const { data: team } = await client
    .from("glpm_teams")
    .select("sm_id,name,manager_sm_id,manager_name")
    .eq("sm_id", opts.teamSmId)
    .maybeSingle();
  if (!team) return null;

  let seasonId = opts.seasonId ?? null;
  if (seasonId == null) {
    const { data: latest } = await client
      .from("glpm_matches")
      .select("season_id")
      .or(`home_team_sm_id.eq.${opts.teamSmId},away_team_sm_id.eq.${opts.teamSmId}`)
      .in("league_sm_id", DEFAULT_GLPM_LEAGUE_IDS)
      .order("kickoff_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    seasonId = latest?.season_id ?? null;
  }

  const { data: teamMatches } = await client
    .from("glpm_matches")
    .select("season_id,league_sm_id")
    .or(`home_team_sm_id.eq.${opts.teamSmId},away_team_sm_id.eq.${opts.teamSmId}`)
    .in("league_sm_id", DEFAULT_GLPM_LEAGUE_IDS)
    .limit(400);
  const seasonIds = [
    ...new Set(
      (teamMatches ?? [])
        .map((row) => row.season_id)
        .filter((id): id is number => id != null)
    ),
  ];
  let seasons: Array<{ sm_id: number; name: string | null; competition_id: number }> = [];
  if (seasonIds.length) {
    const { data: seasonRows } = await client
      .from("glpm_seasons")
      .select("sm_id,name,competition_id")
      .in("sm_id", seasonIds)
      .order("sm_id", { ascending: false });
    seasons = seasonRows ?? [];
  }
  const competitionIds = [...new Set(seasons.map((s) => s.competition_id))];
  const { data: competitionRows } = competitionIds.length
    ? await client.from("glpm_competitions").select("sm_id,name").in("sm_id", competitionIds)
    : { data: [] };
  const competitions = competitionRows ?? [];
  if (opts.competitionId != null) {
    seasons = seasons.filter((s) => s.competition_id === opts.competitionId);
  }
  if (seasonId == null || !seasons.some((s) => s.sm_id === seasonId)) {
    seasonId = seasons[0]?.sm_id ?? seasonId;
  }

  let coach: { name: string; start: string | null; end: string | null; tenure: string | null } | null =
    null;
  if (team.manager_sm_id != null) {
    const { data: coachRow } = await client
      .from("glpm_coaches")
      .select("name,payload")
      .eq("sm_id", team.manager_sm_id)
      .maybeSingle();
    const payload = coachRow?.payload as
      | { teams?: Array<{ team_id?: number; start?: string; end?: string | null; active?: boolean }> }
      | null;
    const link =
      payload?.teams?.find((t) => t.team_id === opts.teamSmId && t.active) ??
      payload?.teams?.find((t) => t.team_id === opts.teamSmId) ??
      null;
    coach = {
      name: coachRow?.name ?? team.manager_name ?? "Unknown",
      start: link?.start ?? null,
      end: link?.end ?? null,
      tenure: link?.start ? `${link.start}${link.active || !link.end ? " to present" : ` to ${link.end}`}` : null,
    };
  } else if (team.manager_name) {
    coach = { name: team.manager_name, start: null, end: null, tenure: null };
  }
  if (!coach) {
    const { data: latest } = await client
      .from("glpm_matches")
      .select("payload,home_team_sm_id,away_team_sm_id")
      .or(`home_team_sm_id.eq.${opts.teamSmId},away_team_sm_id.eq.${opts.teamSmId}`)
      .in("league_sm_id", DEFAULT_GLPM_LEAGUE_IDS)
      .lte("kickoff_at", new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString())
      .order("kickoff_at", { ascending: false })
      .limit(12);
    for (const match of latest ?? []) {
      const coaches = (match.payload as { coaches?: Array<{ id?: number; common_name?: string; name?: string; meta?: { participant_id?: number } }> } | null)?.coaches ?? [];
      const hit = coaches.find((c) => c.meta?.participant_id === opts.teamSmId);
      if (!hit) continue;
      let tenure: string | null = null;
      let start: string | null = null;
      let end: string | null = null;
      if (hit.id != null) {
        const { data: coachRow } = await client
          .from("glpm_coaches")
          .select("name,payload")
          .eq("sm_id", hit.id)
          .maybeSingle();
        const payload = coachRow?.payload as
          | { teams?: Array<{ team_id?: number; start?: string; end?: string | null; active?: boolean }> }
          | null;
        const link =
          payload?.teams?.find((t) => t.team_id === opts.teamSmId && t.active) ??
          payload?.teams?.find((t) => t.team_id === opts.teamSmId) ??
          null;
        start = link?.start ?? null;
        end = link?.end ?? null;
        tenure = start ? `${start}${link?.active || !end ? " to present" : ` to ${end}`}` : null;
        coach = {
          name: coachRow?.name ?? hit.common_name ?? hit.name ?? "Unknown",
          start,
          end,
          tenure,
        };
        if (!tenure && hit.id != null && process.env.SPORTMONKS_API_TOKEN) {
          try {
            const sm = createSportmonksClient();
            const remote = await sm.get<{ data?: { name?: string; teams?: Array<{ team_id?: number; start?: string; end?: string | null; active?: boolean }> } }>(
              `/coaches/${hit.id}`,
              { include: "teams" }
            );
            const remoteLink =
              remote.data?.teams?.find((t) => t.team_id === opts.teamSmId && t.active) ??
              remote.data?.teams?.find((t) => t.team_id === opts.teamSmId) ??
              null;
            if (remoteLink?.start) {
              coach.start = remoteLink.start;
              coach.end = remoteLink.end ?? null;
              coach.tenure = `${remoteLink.start}${remoteLink.active || !remoteLink.end ? " to present" : ` to ${remoteLink.end}`}`;
            }
            if (remote.data?.name) coach.name = remote.data.name;
            await client.from("glpm_coaches").upsert({
              sm_id: hit.id,
              name: coach.name,
              payload: remote.data ?? null,
              synced_at: new Date().toISOString(),
            });
          } catch {
            // Tenure stays unknown if SportMonks coach payload is unavailable.
          }
        }
      } else {
        coach = { name: hit.common_name ?? hit.name ?? "Unknown", start: null, end: null, tenure: null };
      }
      break;
    }
  }

  const formationCounts = new Map<string, number>();
  const xiCounts = new Map<string, { count: number; names: string[] }>();
  const playerAgg = new Map<
    number,
    {
      playerSmId: number;
      name: string;
      starts: number;
      minutes: number | null;
      minutesKnown: boolean;
      xg: number | null;
      xgMinutes: number;
    }
  >();

  try {
    const history: Array<{
      match_sm_id: number;
      player_sm_id: number;
      player_name: string | null;
      started: boolean;
      minutes: number | null;
      formation: string | null;
    }> = [];
    for (let from = 0; from < 8000; from += 1000) {
      let q = client
        .from("glpm_match_lineup_history")
        .select("match_sm_id,player_sm_id,player_name,started,minutes,formation")
        .eq("team_sm_id", opts.teamSmId)
        .range(from, from + 999);
      if (seasonId != null) q = q.eq("season_id", seasonId);
      const { data } = await q;
      history.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    const matchIds = [...new Set((history ?? []).map((r) => r.match_sm_id))];
    const regular = await loadRegularSeasonMatchIds(client, seasonId, matchIds);
    const startersByMatch = new Map<number, string[]>();
    const formationMatches = new Map<string, Set<number>>();
    for (const row of history ?? []) {
      if (!regular.has(row.match_sm_id)) continue;
      if (row.formation && row.started) {
        const seen = formationMatches.get(row.formation) ?? new Set<number>();
        seen.add(row.match_sm_id);
        formationMatches.set(row.formation, seen);
      }
      const cur = playerAgg.get(row.player_sm_id) ?? {
        playerSmId: row.player_sm_id,
        name: row.player_name ?? `Player ${row.player_sm_id}`,
        starts: 0,
        minutes: null,
        minutesKnown: false,
        xg: null,
        xgMinutes: 0,
      };
      if (row.started) {
        cur.starts += 1;
        const list = startersByMatch.get(row.match_sm_id) ?? [];
        list.push(cur.name);
        startersByMatch.set(row.match_sm_id, list);
      }
      if (row.minutes != null) {
        cur.minutes = (cur.minutes ?? 0) + row.minutes;
        cur.minutesKnown = true;
      }
      playerAgg.set(row.player_sm_id, cur);
    }
    for (const [formation, matches] of formationMatches) {
      formationCounts.set(formation, matches.size);
    }
    for (const names of startersByMatch.values()) {
      const key = [...names].sort().join(" | ");
      const cur = xiCounts.get(key) ?? { count: 0, names: [...names].sort() };
      cur.count += 1;
      xiCounts.set(key, cur);
    }
  } catch {
    // History may be empty before ingest.
  }

  let coverage: { coverage: number; finished: number; withXg: number } | null = null;
  if (seasonId != null) {
    try {
      const { data } = await client
        .from("glpm_player_xg_coverage")
        .select("coverage,finished_regular_matches,matches_with_player_xg")
        .eq("season_id", seasonId)
        .maybeSingle();
      if (data) {
        coverage = {
          coverage: Number(data.coverage),
          finished: data.finished_regular_matches,
          withXg: data.matches_with_player_xg,
        };
      }
    } catch {
      coverage = null;
    }
  }

  const showSeasonXg = coverage != null && coverage.coverage >= 0.5;
  if (showSeasonXg && seasonId != null) {
    try {
      const xgRows: Array<{ player_sm_id: number; xg: number | null; minutes: number | null }> = [];
      for (let from = 0; from < 8000; from += 1000) {
        const { data } = await client
          .from("glpm_player_match_xg")
          .select("player_sm_id,xg,minutes,match_sm_id")
          .eq("team_sm_id", opts.teamSmId)
          .eq("season_id", seasonId)
          .range(from, from + 999);
        xgRows.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      for (const row of xgRows) {
        const cur = playerAgg.get(row.player_sm_id);
        if (!cur) continue;
        if (row.xg == null) continue;
        cur.xg = (cur.xg ?? 0) + Number(row.xg);
        cur.xgMinutes += row.minutes ?? 0;
      }
    } catch {
      // leave xG null
    }
  }

  const { data: style } =
    seasonId != null
      ? await client
          .from("glpm_team_style_snapshots")
          .select("*")
          .eq("team_sm_id", opts.teamSmId)
          .eq("season_id", seasonId)
          .order("as_of_date", { ascending: false })
          .limit(1)
          .maybeSingle()
      : { data: null };

  const vsStyle = seasonId != null ? await aggregateVsStyleLift(client, opts.teamSmId, seasonId) : [];
  const availability = await loadTeamAvailability(client, opts.teamSmId);

  const players = [...playerAgg.values()]
    .sort((a, b) => (b.minutes ?? -1) - (a.minutes ?? -1) || b.starts - a.starts)
    .map((p) => {
      const per90 =
        showSeasonXg && p.xg != null && p.xgMinutes >= 270
          ? Math.round((p.xg / p.xgMinutes) * 90 * 100) / 100
          : null;
      return {
        playerSmId: p.playerSmId,
        name: p.name,
        starts: p.starts,
        minutes: p.minutesKnown ? p.minutes : null,
        xg: showSeasonXg ? p.xg : null,
        xgPer90: per90,
      };
    });

  return {
    team: { smId: team.sm_id, name: team.name },
    seasonId,
    seasons,
    competitions,
    formations: [...formationCounts.entries()]
      .map(([formation, matches]) => ({ formation, matches }))
      .sort((a, b) => b.matches - a.matches)
      .slice(0, 6),
    recurringXis: [...xiCounts.values()].sort((a, b) => b.count - a.count).slice(0, 5),
    coach,
    style,
    vsStyle,
    players,
    coverage,
    showSeasonXg,
    availability,
  };
}
