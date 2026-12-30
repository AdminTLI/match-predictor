import type { SupabaseClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { cacheAgeLimitKey } from "@/lib/cache-age-limit";
import { requireServiceClient, type Database } from "@/lib/supabase";
import { loadTeamAvailability } from "@/lib/glpm/availability";
import { loadRegularSeasonMatchIds, loadFinishedSeasonMatches } from "@/lib/glpm/load-regular-season-matches";
import { DEFAULT_GLPM_LEAGUE_IDS } from "@/lib/sportmonks/constants";
import { createSportmonksClient } from "@/lib/sportmonks/client";
import { aggregateVsStyleLift } from "@/lib/glpm-cx/vs-style";
import { resolveClubLogo, imagePathFromPayload } from "@/lib/glpm/club-logo";
import { assignClubSlugs, clubTeamPageHref } from "@/lib/glpm/team-slug";
import { loadClubSlugInputs } from "@/lib/glpm/load-club-slugs";
import { loadGlpmStandingsForCompetition } from "@/lib/glpm/load-standings";
import { loadGlpmHubCatalogCached } from "@/lib/glpm/hub-catalog";
import { pickFixtureSeasonId } from "@/lib/glpm/season-ready";
import { loadLatestRatingVector, loadStyleSnapshot } from "@/lib/glpm/load-vectors";
import { loadTeamSeasonProgress, type TeamSeasonProgress } from "@/lib/glpm/season-progress";
import { resolveTeamDefaultXi, type ResolvedXi, type ResolvedXiPlayer } from "@/lib/glpm/resolve-default-xi";
import {
  benchFromFixture,
  lastPlayedXiFromFixture,
  lastPlayedXiFromHistory,
  nextMatchSourceLabel,
} from "@/lib/glpm/team-page-xi";
import { kickoffHasStarted } from "@/lib/glpm/home-fixtures-window";
import { sortUpcomingFixtures, type UpcomingFixtureRow } from "@/lib/glpm/upcoming-fixtures";
import { loadTeamUpcomingCards } from "@/lib/glpm/team-upcoming-cards";
import type { GlpmHubUpcomingMatch } from "@/lib/glpm/hub-types";
import { isRegularSeasonMatch } from "@/lib/glpm/regular-season";
import { resolveCalibratedMatchXg } from "@/lib/glpm/xg-hub-load";
import { xgScoreFromTotals } from "@/lib/glpm/xg-table";
import { expectedPointsFromXg } from "@/lib/glpm/xg-table";
import {
  aggregateCountingStatsFromFixtures,
  type PlayerCountingStats,
} from "@/lib/glpm/player-counting-stats";
import {
  loadUnderstatPlayerSeasonRows,
  understatPlayerKey,
} from "@/lib/glpm/understat-player-season";
import { PRIMARY_LABELS, PRIMARY_ORDER } from "@/lib/glpm/engine";

type Client = SupabaseClient<Database>;

const UPCOMING_LIMIT = 38;

// Match payloads run to 400KB each, so read only the part that is needed.
// Typed as string: the Supabase type parser cannot resolve JSON paths here.
const COACHES_SELECT: string = "coaches:payload->coaches";
const LINEUPS_SELECT: string = "sm_id,lineups:payload->lineups";

export type TeamIdentityXi = ResolvedXi & {
  bench: ResolvedXiPlayer[];
  benchLabel: "Substitutes" | "Squad";
  match: {
    matchSmId: number;
    opponentName: string;
    opponentSmId: number;
    isHome: boolean;
    score: string | null;
    matchDate: string | null;
    kickoffAt: string | null;
  } | null;
};

export type TeamIdentityPlayer = {
  playerSmId: number;
  name: string;
  photoUrl: string | null;
  position: string | null;
  jersey: number | null;
  apps: number;
  starts: number;
  minutes: number | null;
  goals: number | null;
  assists: number | null;
  shots: number | null;
  keyPasses: number | null;
  xg: number | null;
  xa: number | null;
  xgPer90: number | null;
};

function scoreLabel(home: number | null, away: number | null): string | null {
  if (home == null || away == null) return null;
  return `${home} - ${away}`;
}

async function loadTeamCoach(
  client: Client,
  team: { manager_sm_id: number | null; manager_name: string | null },
  teamSmId: number
) {
  let coach: {
    name: string;
    start: string | null;
    end: string | null;
    tenure: string | null;
    photoUrl: string | null;
  } | null = null;
  if (team.manager_sm_id != null) {
    const { data: coachRow } = await client
      .from("glpm_coaches")
      .select("name,payload")
      .eq("sm_id", team.manager_sm_id)
      .maybeSingle();
    const payload = coachRow?.payload as
      | {
          image_path?: string;
          teams?: Array<{ team_id?: number; start?: string; end?: string | null; active?: boolean }>;
        }
      | null;
    const link =
      payload?.teams?.find((t) => t.team_id === teamSmId && t.active) ??
      payload?.teams?.find((t) => t.team_id === teamSmId) ??
      null;
    coach = {
      name: coachRow?.name ?? team.manager_name ?? "Unknown",
      start: link?.start ?? null,
      end: link?.end ?? null,
      tenure: link?.start ? `${link.start}${link.active || !link.end ? " to present" : ` to ${link.end}`}` : null,
      photoUrl: imagePathFromPayload(coachRow?.payload),
    };
  } else if (team.manager_name) {
    coach = { name: team.manager_name, start: null, end: null, tenure: null, photoUrl: null };
  }
  if (!coach) {
    const { data: latest } = await client
      .from("glpm_matches")
      .select(COACHES_SELECT)
      .or(`home_team_sm_id.eq.${teamSmId},away_team_sm_id.eq.${teamSmId}`)
      .in("league_sm_id", DEFAULT_GLPM_LEAGUE_IDS)
      .lte("kickoff_at", new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString())
      .order("kickoff_at", { ascending: false })
      .limit(12);
    for (const match of (latest ?? []) as unknown as Array<{ coaches: unknown }>) {
      const coaches = (match.coaches as Array<{ id?: number; common_name?: string; name?: string; meta?: { participant_id?: number } }> | null) ?? [];
      const hit = coaches.find((c) => c.meta?.participant_id === teamSmId);
      if (!hit) continue;
      let tenure: string | null = null;
      let start: string | null = null;
      let end: string | null = null;
      let photoUrl: string | null = null;
      if (hit.id != null) {
        const { data: coachRow } = await client
          .from("glpm_coaches")
          .select("name,payload")
          .eq("sm_id", hit.id)
          .maybeSingle();
        const payload = coachRow?.payload as
          | {
              image_path?: string;
              teams?: Array<{ team_id?: number; start?: string; end?: string | null; active?: boolean }>;
            }
          | null;
        const link =
          payload?.teams?.find((t) => t.team_id === teamSmId && t.active) ??
          payload?.teams?.find((t) => t.team_id === teamSmId) ??
          null;
        start = link?.start ?? null;
        end = link?.end ?? null;
        tenure = start ? `${start}${link?.active || !end ? " to present" : ` to ${end}`}` : null;
        photoUrl = imagePathFromPayload(coachRow?.payload);
        coach = {
          name: coachRow?.name ?? hit.common_name ?? hit.name ?? "Unknown",
          start,
          end,
          tenure,
          photoUrl,
        };
        if (!tenure && hit.id != null && process.env.SPORTMONKS_API_TOKEN) {
          try {
            const sm = createSportmonksClient();
            const remote = await sm.get<{ data?: { name?: string; image_path?: string; teams?: Array<{ team_id?: number; start?: string; end?: string | null; active?: boolean }> } }>(
              `/coaches/${hit.id}`,
              { include: "teams" }
            );
            const remoteLink =
              remote.data?.teams?.find((t) => t.team_id === teamSmId && t.active) ??
              remote.data?.teams?.find((t) => t.team_id === teamSmId) ??
              null;
            if (remoteLink?.start) {
              coach.start = remoteLink.start;
              coach.end = remoteLink.end ?? null;
              coach.tenure = `${remoteLink.start}${remoteLink.active || !remoteLink.end ? " to present" : ` to ${remoteLink.end}`}`;
            }
            if (remote.data?.name) coach.name = remote.data.name;
            if (remote.data?.image_path) coach.photoUrl = remote.data.image_path;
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
        coach = {
          name: hit.common_name ?? hit.name ?? "Unknown",
          start: null,
          end: null,
          tenure: null,
          photoUrl: null,
        };
      }
      break;
    }
  }
  return coach;
}

export async function loadTeamIdentity(
  client: Client,
  opts: { teamSmId: number; seasonId?: number | null; competitionId?: number | null }
) {
  const [
    { data: team, error: teamError },
    slugInputs,
    { data: latest },
    catalog,
    { data: teamMatches, error: matchesError },
    availability,
  ] = await Promise.all([
    client
      .from("glpm_teams")
      .select("sm_id,name,official_name,city,area_name,stadium_name,manager_sm_id,manager_name,payload")
      .eq("sm_id", opts.teamSmId)
      .maybeSingle(),
    loadClubSlugInputs(client),
    client
      .from("glpm_matches")
      .select("season_id,league_sm_id")
      .or(`home_team_sm_id.eq.${opts.teamSmId},away_team_sm_id.eq.${opts.teamSmId}`)
      .in("league_sm_id", DEFAULT_GLPM_LEAGUE_IDS)
      .order("kickoff_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    loadGlpmHubCatalogCached(),
    client
      .from("glpm_matches")
      .select("season_id,league_sm_id")
      .or(`home_team_sm_id.eq.${opts.teamSmId},away_team_sm_id.eq.${opts.teamSmId}`)
      .in("league_sm_id", DEFAULT_GLPM_LEAGUE_IDS)
      .limit(400),
    loadTeamAvailability(client, opts.teamSmId),
  ]);
  // Throw rather than return a hollow page that would then be cached.
  if (teamError || matchesError) {
    throw new Error((teamError ?? matchesError)!.message);
  }
  if (!team) return null;

  const slugs = assignClubSlugs(slugInputs);
  const teamSlug = slugs.get(team.sm_id) ?? team.name.toLowerCase().replace(/\s+/g, "-");

  const competitionId = opts.competitionId ?? latest?.league_sm_id ?? null;
  let seasonId =
    competitionId != null
      ? pickFixtureSeasonId(catalog.seasonList, catalog.readiness, competitionId)
      : null;
  if (seasonId == null) seasonId = latest?.season_id ?? null;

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
  if (competitionId != null) {
    seasons = seasons.filter((s) => s.competition_id === competitionId);
  }
  if (seasonId == null || !seasons.some((s) => s.sm_id === seasonId)) {
    seasonId = seasons[0]?.sm_id ?? seasonId;
  }
  const seasonMeta = seasons.find((s) => s.sm_id === seasonId) ?? null;
  const league =
    competitions.find((c) => c.sm_id === (seasonMeta?.competition_id ?? competitionId)) ??
    competitions[0] ??
    null;

  const formationCounts = new Map<string, number>();
  const xiCounts = new Map<string, { count: number; names: string[] }>();
  const playerAgg = new Map<
    number,
    {
      playerSmId: number;
      name: string;
      starts: number;
      apps: number;
      minutes: number | null;
      minutesKnown: boolean;
      xg: number | null;
      xgMinutes: number;
      jersey: number | null;
      buckets: Map<string, number>;
    }
  >();

  const history: Array<{
    match_sm_id: number;
    player_sm_id: number;
    player_name: string | null;
    started: boolean;
    minutes: number | null;
    formation: string | null;
    position_bucket: string | null;
    jersey_number: number | null;
    kickoff_at: string | null;
  }> = [];

  const loadHistory = async () => {
    try {
      for (let from = 0; from < 8000; from += 1000) {
        let q = client
          .from("glpm_match_lineup_history")
          .select(
            "match_sm_id,player_sm_id,player_name,started,minutes,formation,position_bucket,jersey_number,kickoff_at"
          )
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
          apps: 0,
          minutes: null,
          minutesKnown: false,
          xg: null,
          xgMinutes: 0,
          jersey: row.jersey_number,
          buckets: new Map<string, number>(),
        };
        cur.apps += 1;
        if (row.jersey_number != null) cur.jersey = row.jersey_number;
        if (row.position_bucket) {
          cur.buckets.set(row.position_bucket, (cur.buckets.get(row.position_bucket) ?? 0) + 1);
        }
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
  };

  const loadSeasonXg = async () => {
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

    const xgRows: Array<{ player_sm_id: number; xg: number | null; minutes: number | null }> = [];
    const showSeasonXg = coverage != null && coverage.coverage >= 0.5;
    if (showSeasonXg && seasonId != null) {
      try {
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
      } catch {
        // leave xG null
      }
    }
    return { coverage, showSeasonXg, xgRows };
  };

  const [
    coach,
    ,
    { coverage, showSeasonXg, xgRows },
    style,
    vsStyle,
    finished,
    upcomingRaw,
    standings,
    ratingVector,
    seasonProgress,
  ] = await Promise.all([
    loadTeamCoach(client, team, opts.teamSmId),
    loadHistory(),
    loadSeasonXg(),
    seasonId != null ? loadStyleSnapshot(client, { teamSmId: opts.teamSmId, seasonId }) : null,
    seasonId != null ? aggregateVsStyleLift(client, opts.teamSmId, seasonId) : [],
    seasonId != null ? loadFinishedSeasonMatches(client, seasonId) : [],
    seasonId != null
      ? client
          .from("glpm_matches")
          .select(
            "sm_id,home_team_sm_id,away_team_sm_id,match_date,kickoff_at,venue,venue_sm_id,gameweek,payload,league_sm_id,home_score,away_score,stage_name,stage_type"
          )
          .eq("season_id", seasonId)
          .or(`home_team_sm_id.eq.${opts.teamSmId},away_team_sm_id.eq.${opts.teamSmId}`)
          .or("home_score.is.null,away_score.is.null")
          .order("kickoff_at", { ascending: true, nullsFirst: false })
          .order("match_date", { ascending: true })
          .limit(48)
      : { data: [] as Array<Record<string, unknown>> },
    seasonId != null && league
      ? loadGlpmStandingsForCompetition(client, {
          competitionId: league.sm_id,
          leagueName: league.name,
          seasonId,
        })
      : null,
    seasonId != null
      ? loadLatestRatingVector(client, { teamSmId: opts.teamSmId, seasonId })
      : null,
    seasonId != null
      ? loadTeamSeasonProgress(client, { seasonId, teamSmId: opts.teamSmId }).catch(
          (): TeamSeasonProgress | null => null
        )
      : null,
  ]);
  for (const row of xgRows) {
    const cur = playerAgg.get(row.player_sm_id);
    if (!cur) continue;
    if (row.xg == null) continue;
    cur.xg = (cur.xg ?? 0) + Number(row.xg);
    cur.xgMinutes += row.minutes ?? 0;
  }

  const teamFinished = finished
    .filter((m) => m.home_team_sm_id === opts.teamSmId || m.away_team_sm_id === opts.teamSmId)
    .sort((a, b) =>
      String(b.kickoff_at ?? b.match_date ?? "").localeCompare(String(a.kickoff_at ?? a.match_date ?? ""))
    );

  const nameIds = new Set<number>([opts.teamSmId]);
  for (const match of teamFinished) {
    nameIds.add(match.home_team_sm_id);
    nameIds.add(match.away_team_sm_id);
  }

  const upcomingFiltered = ((upcomingRaw.data ?? []) as Array<{
    sm_id: number;
    home_team_sm_id: number;
    away_team_sm_id: number;
    match_date: string | null;
    kickoff_at: string | null;
    venue: string | null;
    venue_sm_id: number | null;
    gameweek: number | null;
    payload: unknown;
    league_sm_id: number | null;
    home_score: number | null;
    away_score: number | null;
    stage_name: string | null;
    stage_type: string | null;
  }>)
    .filter((row) => isRegularSeasonMatch(row))
    .filter((row) => !kickoffHasStarted(row.kickoff_at) || row.kickoff_at == null)
    .slice(0, UPCOMING_LIMIT);

  for (const row of upcomingFiltered) {
    nameIds.add(row.home_team_sm_id);
    nameIds.add(row.away_team_sm_id);
  }

  const { data: nameRows } = nameIds.size
    ? await client.from("glpm_teams").select("sm_id,name,payload").in("sm_id", [...nameIds])
    : { data: [] };
  const names = new Map((nameRows ?? []).map((row) => [row.sm_id, row] as const));

  const competitionName = (leagueId: number | null) =>
    competitions.find((c) => c.sm_id === leagueId)?.name ?? league?.name ?? null;

  const upcomingFixtures: UpcomingFixtureRow[] = sortUpcomingFixtures(
    upcomingFiltered.map((row) => {
      const isHome = row.home_team_sm_id === opts.teamSmId;
      const opponentSmId = isHome ? row.away_team_sm_id : row.home_team_sm_id;
      const home = names.get(row.home_team_sm_id);
      const away = names.get(row.away_team_sm_id);
      const opponent = names.get(opponentSmId);
      return {
        matchSmId: row.sm_id,
        matchDate: row.match_date,
        kickoffAt: row.kickoff_at,
        homeTeamSmId: row.home_team_sm_id,
        awayTeamSmId: row.away_team_sm_id,
        homeName: home?.name ?? `Team ${row.home_team_sm_id}`,
        awayName: away?.name ?? `Team ${row.away_team_sm_id}`,
        homeLogoUrl: resolveClubLogo(home?.name ?? "", home?.payload),
        awayLogoUrl: resolveClubLogo(away?.name ?? "", away?.payload),
        competition: competitionName(row.league_sm_id),
        venue: row.venue,
        isHome,
        opponentName: opponent?.name ?? `Team ${opponentSmId}`,
        opponentSmId,
        opponentLogoUrl: resolveClubLogo(opponent?.name ?? "", opponent?.payload),
      };
    })
  );
  const upcomingById = new Map(upcomingFiltered.map((row) => [row.sm_id, row]));
  const loadUpcomingCards = () =>
    loadTeamUpcomingCards(
      client,
      upcomingFixtures.map((fixture) => {
        const row = upcomingById.get(fixture.matchSmId);
        return {
          sm_id: fixture.matchSmId,
          home_team_sm_id: fixture.homeTeamSmId,
          away_team_sm_id: fixture.awayTeamSmId,
          match_date: fixture.matchDate,
          kickoff_at: fixture.kickoffAt,
          venue: fixture.venue,
          venue_sm_id: row?.venue_sm_id ?? null,
          gameweek: row?.gameweek ?? null,
          payload: row?.payload ?? null,
          homeName: fixture.homeName,
          awayName: fixture.awayName,
        };
      })
    );

  const lastFinished = teamFinished[0] ?? null;
  const lastMatch = lastFinished
    ? {
        matchSmId: lastFinished.sm_id,
        isHome: lastFinished.home_team_sm_id === opts.teamSmId,
        opponentSmId:
          lastFinished.home_team_sm_id === opts.teamSmId
            ? lastFinished.away_team_sm_id
            : lastFinished.home_team_sm_id,
        opponentName:
          names.get(
            lastFinished.home_team_sm_id === opts.teamSmId
              ? lastFinished.away_team_sm_id
              : lastFinished.home_team_sm_id
          )?.name ?? "Opponent",
        homeScore: lastFinished.home_score,
        awayScore: lastFinished.away_score,
        score: scoreLabel(lastFinished.home_score, lastFinished.away_score),
        matchDate: lastFinished.match_date,
        kickoffAt: lastFinished.kickoff_at,
      }
    : null;

  const finishedIds = teamFinished.map((m) => m.sm_id);
  const nextFixture = upcomingFixtures[0] ?? null;
  // Player totals only read the lineups, which are about half of each payload.
  const lineupsByMatch = new Map<number, unknown>();
  const loadFinishedLineups = () =>
    Promise.all(
      chunkIds(finishedIds, 20).map(async (ids) => {
        const { data } = await client
          .from("glpm_matches")
          .select(LINEUPS_SELECT)
          .in("sm_id", ids);
        for (const row of (data ?? []) as unknown as Array<{ sm_id: number; lineups: unknown }>) {
          lineupsByMatch.set(row.sm_id, { lineups: row.lineups });
        }
      })
    );
  const loadPayload = async (matchSmId: number): Promise<unknown> => {
    const { data } = await client
      .from("glpm_matches")
      .select("payload")
      .eq("sm_id", matchSmId)
      .maybeSingle();
    return data?.payload ?? null;
  };
  const loadNextXi = async (matchSmId: number) => {
    const payload = await loadPayload(matchSmId);
    const resolved = await resolveTeamDefaultXi(client, {
      teamSmId: opts.teamSmId,
      seasonId,
      matchSmId,
      payload,
      mode: "display",
    });
    return { resolved, payload };
  };
  const stats: Array<{
    match_sm_id: number;
    team_sm_id: number;
    is_home: boolean;
    goals: number | null;
    xg: number | null;
    xg_conceded: number | null;
    xg_source: string | null;
    payload: unknown;
    shots: number | null;
    shots_on_target: number | null;
    big_chances: number | null;
    possession_pct: number | null;
    ppda: number | null;
  }> = [];
  const loadStats = async () => {
    for (let i = 0; i < finishedIds.length; i += 100) {
      const { data } = await client
        .from("glpm_match_team_stats")
        .select(
          "match_sm_id,team_sm_id,is_home,goals,xg,xg_conceded,xg_source,payload,shots,shots_on_target,big_chances,possession_pct,ppda"
        )
        .in("match_sm_id", finishedIds.slice(i, i + 100));
      stats.push(...((data ?? []) as typeof stats));
    }
  };
  const playerIds = [...playerAgg.keys()];
  const loadPlayers = async () =>
    playerIds.length
      ? client
          .from("glpm_players")
          .select("sm_id,short_name,first_name,last_name,payload")
          .in("sm_id", playerIds)
      : { data: [] };

  const [upcoming, lastPayloadRow, nextXi, { data: playerRows }]: [
    GlpmHubUpcomingMatch[],
    unknown,
    Awaited<ReturnType<typeof loadNextXi>> | null,
    Awaited<ReturnType<typeof loadPlayers>>,
    unknown,
    unknown,
  ] = await Promise.all([
    loadUpcomingCards(),
    lastFinished ? loadPayload(lastFinished.sm_id) : null,
    nextFixture ? loadNextXi(nextFixture.matchSmId) : null,
    loadPlayers(),
    loadFinishedLineups(),
    loadStats(),
  ]);

  let lastOfficialXi: TeamIdentityXi | null = null;
  if (lastFinished) {
    const lastPayload = lastPayloadRow ?? lastFinished.payload;
    const payloadXi = lastPlayedXiFromFixture(lastPayload, opts.teamSmId);
    const bench = benchFromFixture(
      lastPayload && typeof lastPayload === "object" ? (lastPayload as never) : null,
      opts.teamSmId
    );
    if (payloadXi) {
      lastOfficialXi = {
        ...payloadXi,
        bench,
        benchLabel: "Substitutes",
        match: {
          matchSmId: lastFinished.sm_id,
          opponentName: lastMatch?.opponentName ?? "Opponent",
          opponentSmId: lastMatch?.opponentSmId ?? 0,
          isHome: lastMatch?.isHome ?? true,
          score: lastMatch?.score ?? null,
          matchDate: lastFinished.match_date,
          kickoffAt: lastFinished.kickoff_at,
        },
      };
    } else {
      const historyRows = history.filter((row) => row.match_sm_id === lastFinished.sm_id);
      const fromHistory = lastPlayedXiFromHistory(historyRows);
      if (fromHistory) {
        lastOfficialXi = {
          ...fromHistory.xi,
          bench: fromHistory.bench,
          benchLabel: "Substitutes",
          match: {
            matchSmId: lastFinished.sm_id,
            opponentName: lastMatch?.opponentName ?? "Opponent",
            opponentSmId: lastMatch?.opponentSmId ?? 0,
            isHome: lastMatch?.isHome ?? true,
            score: lastMatch?.score ?? null,
            matchDate: lastFinished.match_date,
            kickoffAt: lastFinished.kickoff_at,
          },
        };
      }
    }
  }

  let nextMatchXi: TeamIdentityXi | null = null;
  if (nextFixture && nextXi) {
    const { resolved, payload: nextPayload } = nextXi;
    const officialBench =
      resolved.source === "official"
        ? benchFromFixture((nextPayload as never) ?? null, opts.teamSmId)
        : [];
    const xiIds = new Set(resolved.players.map((p) => p.playerSmId));
    const unavailable = new Set(availability.players.map((p) => p.playerSmId));
    const jerseyByPlayer = new Map(
      [...playerAgg.values()].map((p) => [p.playerSmId, p.jersey] as const)
    );
    const withJerseys = (players: ResolvedXiPlayer[]) =>
      players.map((player) => ({
        ...player,
        jerseyNumber: player.jerseyNumber ?? jerseyByPlayer.get(player.playerSmId) ?? null,
      }));
    const remainingSquad: ResolvedXiPlayer[] = [...playerAgg.values()]
      .filter((p) => !xiIds.has(p.playerSmId) && !unavailable.has(p.playerSmId))
      .sort((a, b) => b.starts - a.starts)
      .slice(0, 12)
      .map((p) => ({
        playerSmId: p.playerSmId,
        playerName: p.name,
        bucket: (mostCommonBucket(p.buckets) ?? "MID") as ResolvedXiPlayer["bucket"],
        jerseyNumber: p.jersey,
      }));
    nextMatchXi = {
      ...resolved,
      players: withJerseys(resolved.players),
      sourceLabel: nextMatchSourceLabel(resolved),
      bench: withJerseys(resolved.source === "official" ? officialBench : remainingSquad),
      benchLabel: resolved.source === "official" ? "Substitutes" : "Squad",
      match: {
        matchSmId: nextFixture.matchSmId,
        opponentName: nextFixture.opponentName,
        opponentSmId: nextFixture.opponentSmId,
        isHome: nextFixture.isHome,
        score: null,
        matchDate: nextFixture.matchDate,
        kickoffAt: nextFixture.kickoffAt,
      },
    };
  }

  const statsByMatchTeam = new Map(
    stats.map((row) => [`${row.match_sm_id}:${row.team_sm_id}`, row] as const)
  );

  let xgf = 0;
  let xga = 0;
  let xgN = 0;
  let gf = 0;
  let ga = 0;
  let possSum = 0;
  let possN = 0;
  let ppdaSum = 0;
  let ppdaN = 0;
  const matchXg: Array<{
    matchSmId: number;
    date: string | null;
    opponentName: string;
    isHome: boolean;
    xgFor: number | null;
    xgAgainst: number | null;
    goalsFor: number | null;
    goalsAgainst: number | null;
  }> = [];
  const splits = {
    home: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, xgf: 0, xga: 0, xgN: 0 },
    away: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, xgf: 0, xga: 0, xgN: 0 },
  };

  for (const match of [...teamFinished].reverse()) {
    const isHome = match.home_team_sm_id === opts.teamSmId;
    const own = statsByMatchTeam.get(`${match.sm_id}:${opts.teamSmId}`);
    const oppId = isHome ? match.away_team_sm_id : match.home_team_sm_id;
    const opp = statsByMatchTeam.get(`${match.sm_id}:${oppId}`);
    const xgFor = own ? resolveCalibratedMatchXg(own) : null;
    const xgAgainst =
      own?.xg_conceded != null
        ? Number(own.xg_conceded)
        : opp
          ? resolveCalibratedMatchXg(opp)
          : null;
    const goalsFor = isHome ? match.home_score : match.away_score;
    const goalsAgainst = isHome ? match.away_score : match.home_score;
    if (goalsFor != null) gf += Number(goalsFor);
    if (goalsAgainst != null) ga += Number(goalsAgainst);
    if (xgFor != null) {
      xgf += xgFor;
      xgN += 1;
    }
    if (xgAgainst != null) xga += xgAgainst;
    if (own?.possession_pct != null) {
      possSum += Number(own.possession_pct);
      possN += 1;
    }
    if (own?.ppda != null) {
      ppdaSum += Number(own.ppda);
      ppdaN += 1;
    }
    const split = isHome ? splits.home : splits.away;
    split.played += 1;
    if (goalsFor != null && goalsAgainst != null) {
      split.gf += Number(goalsFor);
      split.ga += Number(goalsAgainst);
      if (goalsFor > goalsAgainst) split.won += 1;
      else if (goalsFor === goalsAgainst) split.drawn += 1;
      else split.lost += 1;
    }
    if (xgFor != null) {
      split.xgf += xgFor;
      split.xgN += 1;
    }
    if (xgAgainst != null) split.xga += xgAgainst;
    matchXg.push({
      matchSmId: match.sm_id,
      date: match.match_date,
      opponentName: names.get(oppId)?.name ?? `Team ${oppId}`,
      isHome,
      xgFor,
      xgAgainst,
      goalsFor: goalsFor != null ? Number(goalsFor) : null,
      goalsAgainst: goalsAgainst != null ? Number(goalsAgainst) : null,
    });
  }

  const played = teamFinished.length;
  const metrics = {
    played,
    goalsFor: played ? gf : null,
    goalsAgainst: played ? ga : null,
    xgf: xgN ? Math.round(xgf * 100) / 100 : null,
    xga: xgN ? Math.round(xga * 100) / 100 : null,
    xgScore: xgN ? Math.round(xgScoreFromTotals(xgf, xga) * 100) / 100 : null,
    xpts:
      xgN && played
        ? Math.round(expectedPointsFromXg(xgf / xgN, xga / Math.max(xgN, 1)) * played * 10) / 10
        : null,
    goalsVsXg: xgN ? Math.round((gf - xgf) * 100) / 100 : null,
    possessionAvg: possN ? Math.round((possSum / possN) * 10) / 10 : null,
    ppdaAvg: ppdaN ? Math.round((ppdaSum / ppdaN) * 100) / 100 : null,
  };

  const standing = standings?.rows.find((row) => row.teamSmId === opts.teamSmId) ?? null;

  const ratings = ratingVector
    ? PRIMARY_ORDER.map((key) => ({
        key,
        label: PRIMARY_LABELS[key],
        value: ratingVector.ratings[key],
      }))
    : [];

  const counting = aggregateCountingStatsFromFixtures(
    teamFinished.map((m) => lineupsByMatch.get(m.sm_id) ?? m.payload),
    opts.teamSmId
  );
  const understatRows =
    seasonId != null ? loadUnderstatPlayerSeasonRows(seasonId, team.name) : [];
  const understatByName = new Map(
    understatRows.map((row) => [understatPlayerKey(row.playerName), row] as const)
  );

  const playerMeta = new Map((playerRows ?? []).map((row) => [row.sm_id, row] as const));

  const countingPresent = {
    goals: [...counting.values()].some((s) => s.goals != null) || understatRows.some((r) => r.goals != null),
    assists:
      [...counting.values()].some((s) => s.assists != null) || understatRows.some((r) => r.assists != null),
    shots: [...counting.values()].some((s) => s.shots != null) || understatRows.some((r) => r.shots != null),
    keyPasses:
      [...counting.values()].some((s) => s.keyPasses != null) ||
      understatRows.some((r) => r.keyPasses != null),
    xa: understatRows.some((r) => r.xa != null),
  };

  const players: TeamIdentityPlayer[] = [...playerAgg.values()]
    .sort((a, b) => (b.minutes ?? -1) - (a.minutes ?? -1) || b.starts - a.starts)
    .map((p) => {
      const meta = playerMeta.get(p.playerSmId);
      const statsRow: PlayerCountingStats | undefined = counting.get(p.playerSmId);
      const understat = understatByName.get(understatPlayerKey(p.name));
      const per90 =
        showSeasonXg && p.xg != null && p.xgMinutes >= 270
          ? Math.round((p.xg / p.xgMinutes) * 90 * 100) / 100
          : null;
      const displayName =
        meta?.short_name ||
        [meta?.first_name, meta?.last_name].filter(Boolean).join(" ") ||
        p.name;
      return {
        playerSmId: p.playerSmId,
        name: displayName,
        photoUrl: imagePathFromPayload(meta?.payload),
        position: mostCommonBucket(p.buckets),
        jersey: p.jersey,
        apps: p.apps,
        starts: p.starts,
        minutes: p.minutesKnown ? p.minutes : null,
        goals: statsRow?.goals ?? understat?.goals ?? null,
        assists: statsRow?.assists ?? understat?.assists ?? null,
        shots: statsRow?.shots ?? understat?.shots ?? null,
        keyPasses: statsRow?.keyPasses ?? understat?.keyPasses ?? null,
        xg: showSeasonXg ? p.xg ?? understat?.xg ?? null : null,
        xa: understat?.xa ?? null,
        xgPer90: per90,
      };
    });

  return {
    team: {
      smId: team.sm_id,
      name: team.name,
      slug: teamSlug,
      href: clubTeamPageHref(teamSlug, seasonId, league?.sm_id ?? null),
      logoUrl: resolveClubLogo(team.name, team.payload),
      stadium:
        team.stadium_name ??
        upcomingFixtures.find((row) => row.isHome)?.venue ??
        null,
      city: team.city,
      areaName: team.area_name,
    },
    league: league ? { smId: league.sm_id, name: league.name } : null,
    seasonId,
    seasons,
    competitions,
    standing: standing
      ? {
          rank: standing.rank,
          points: standing.points,
          played: standing.played,
          won: standing.won,
          drawn: standing.drawn,
          lost: standing.lost,
          goalDifference: standing.goalDifference,
          form: standing.form,
        }
      : null,
    lastMatch,
    upcoming,
    lastOfficialXi,
    nextMatchXi,
    formations: [...formationCounts.entries()]
      .map(([formation, matches]) => ({ formation, matches }))
      .sort((a, b) => b.matches - a.matches)
      .slice(0, 6),
    recurringXis: [...xiCounts.values()].sort((a, b) => b.count - a.count).slice(0, 5),
    coach,
    style,
    vsStyle,
    ratings,
    metrics,
    splits: {
      home: finalizeSplit(splits.home),
      away: finalizeSplit(splits.away),
    },
    matchXg,
    seasonProgress,
    players,
    countingPresent,
    coverage,
    showSeasonXg,
    availability,
    nowIso: new Date().toISOString(),
  };
}

function chunkIds(ids: number[], size: number): number[][] {
  return Array.from({ length: Math.ceil(ids.length / size) }, (_, i) =>
    ids.slice(i * size, i * size + size)
  );
}

export type TeamIdentityPayload = NonNullable<Awaited<ReturnType<typeof loadTeamIdentity>>>;

/** Club page data, cached across requests. Holds no user data. */
export async function loadTeamIdentityCached(opts: {
  teamSmId: number;
  competitionId?: number | null;
}): Promise<TeamIdentityPayload | null> {
  const { teamSmId, competitionId = null } = opts;
  if (competitionId != null && !DEFAULT_GLPM_LEAGUE_IDS.includes(competitionId)) {
    return loadTeamIdentity(requireServiceClient(), { teamSmId, competitionId });
  }

  let missing = false;
  try {
    return await unstable_cache(
      async () => {
        const payload = await loadTeamIdentity(requireServiceClient(), {
          teamSmId,
          competitionId,
        });
        if (!payload) {
          missing = true;
          throw new Error("Team not found");
        }
        return payload;
      },
      [
        "glpm-team-identity-v1",
        String(teamSmId),
        String(competitionId ?? "default"),
        cacheAgeLimitKey(1800),
      ],
      { revalidate: 300, tags: ["glpm-hub", "glpm-teams"] }
    )();
  } catch (err) {
    if (missing) return null;
    throw err;
  }
}

function mostCommonBucket(buckets: Map<string, number>): string | null {
  let best: string | null = null;
  let n = 0;
  for (const [bucket, count] of buckets) {
    if (count > n) {
      best = bucket;
      n = count;
    }
  }
  return best;
}

function finalizeSplit(split: {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  xgf: number;
  xga: number;
  xgN: number;
}) {
  return {
    played: split.played,
    won: split.won,
    drawn: split.drawn,
    lost: split.lost,
    gf: split.gf,
    ga: split.ga,
    xgf: split.xgN ? Math.round(split.xgf * 100) / 100 : null,
    xga: split.xgN ? Math.round(split.xga * 100) / 100 : null,
  };
}
