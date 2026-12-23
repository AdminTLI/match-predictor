import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { loadActiveOverrides, loadTeamAvailability, unavailablePlayerIds } from "@/lib/glpm/availability";
import { buildEstimatedXi, type EstimatedXiPlayer } from "@/lib/glpm/estimated-xi";
import { fixtureLineupConfirmed } from "@/lib/glpm/sportmonks/persistIdentityExtras";
import { lineupPositionBucket, type LineupBucket } from "@/lib/glpm/lineup-positions";
import { loadRegularSeasonMatchIds } from "@/lib/glpm/load-regular-season-matches";
import type { SmFixture, SmLineup, SmPredictedLineup } from "@/lib/sportmonks/types";

type Client = SupabaseClient<Database>;

export type ResolvedXiPlayer = {
  playerSmId: number;
  playerName: string;
  bucket: LineupBucket;
};

export type ResolvedXi = {
  source: "official" | "predicted" | "estimated" | "unavailable" | "custom" | "manual";
  sourceLabel: string;
  formation: string | null;
  players: ResolvedXiPlayer[];
  unavailableReason: string | null;
};

function asFixture(payload: unknown): SmFixture | null {
  if (!payload || typeof payload !== "object") return null;
  return payload as SmFixture;
}

function startersFromLineups(lineups: SmLineup[] | undefined, teamId: number): ResolvedXiPlayer[] {
  const out: ResolvedXiPlayer[] = [];
  for (const row of lineups ?? []) {
    if (row.team_id !== teamId || row.type_id !== 11) continue;
    const playerSmId = row.player_id ?? row.player?.id;
    const bucket = lineupPositionBucket(row);
    if (playerSmId == null || !bucket) continue;
    out.push({
      playerSmId,
      playerName: row.player_name ?? row.player?.display_name ?? `Player ${playerSmId}`,
      bucket,
    });
  }
  return out;
}

function fromPredicted(rows: SmPredictedLineup[] | undefined, teamId: number): ResolvedXiPlayer[] {
  const out: ResolvedXiPlayer[] = [];
  for (const row of rows ?? []) {
    if (row.team_id !== teamId) continue;
    const playerSmId = row.player_id ?? row.player?.id;
    const bucket = lineupPositionBucket({
      position_id: row.position_id ?? null,
    });
    if (playerSmId == null || !bucket) continue;
    out.push({
      playerSmId,
      playerName: row.player_name ?? row.player?.display_name ?? `Player ${playerSmId}`,
      bucket,
    });
  }
  return out;
}

function formationFromFixture(fixture: SmFixture, teamId: number): string | null {
  for (const row of fixture.formations ?? []) {
    if (!row || typeof row !== "object") continue;
    const rec = row as { participant_id?: number; team_id?: number; formation?: string };
    if ((rec.participant_id ?? rec.team_id) !== teamId) continue;
    if (typeof rec.formation === "string" && rec.formation.trim()) return rec.formation.trim();
  }
  return null;
}

function formationFromPredicted(rows: SmPredictedLineup[] | undefined, teamId: number): string | null {
  for (const row of rows ?? []) {
    if (row.team_id === teamId && row.formation) return row.formation;
  }
  return null;
}

function isValidXi(players: ResolvedXiPlayer[]): boolean {
  if (players.length !== 11) return false;
  if (new Set(players.map((p) => p.playerSmId)).size !== 11) return false;
  return players.filter((p) => p.bucket === "GK").length === 1;
}

async function loadHistoryPool(
  client: Client,
  teamSmId: number,
  seasonId: number | null
): Promise<{ players: EstimatedXiPlayer[]; formations: string[] }> {
  try {
    const data: Array<{
      player_sm_id: number;
      player_name: string | null;
      position_bucket: string | null;
      started: boolean;
      formation: string | null;
      kickoff_at: string | null;
      match_sm_id: number;
    }> = [];
    for (let from = 0; from < 4000; from += 1000) {
      let q = client
        .from("glpm_match_lineup_history")
        .select("player_sm_id,player_name,position_bucket,started,formation,kickoff_at,match_sm_id")
        .eq("team_sm_id", teamSmId)
        .eq("started", true)
        .order("kickoff_at", { ascending: false })
        .range(from, from + 999);
      if (seasonId != null) q = q.eq("season_id", seasonId);
      const page = await q;
      data.push(...(page.data ?? []));
      if (!page.data || page.data.length < 1000) break;
    }
    const matchIds = [...new Set((data ?? []).map((r) => r.match_sm_id))];
    const regularIds = await loadRegularSeasonMatchIds(client, seasonId, matchIds);
    const starts = new Map<number, EstimatedXiPlayer>();
    const formations: string[] = [];
    const seenMatch = new Set<number>();
    for (const row of data ?? []) {
      if (!regularIds.has(row.match_sm_id)) continue;
      if (row.formation && !seenMatch.has(row.match_sm_id)) {
        formations.push(row.formation);
        seenMatch.add(row.match_sm_id);
      }
      const bucket = row.position_bucket as LineupBucket | null;
      if (!bucket) continue;
      const cur = starts.get(row.player_sm_id) ?? {
        playerSmId: row.player_sm_id,
        playerName: row.player_name ?? `Player ${row.player_sm_id}`,
        bucket,
        starts: 0,
      };
      cur.starts += 1;
      starts.set(row.player_sm_id, cur);
    }
    return { players: [...starts.values()], formations };
  } catch {
    return { players: [], formations: [] };
  }
}

export async function resolveTeamDefaultXi(
  client: Client,
  opts: {
    teamSmId: number;
    seasonId?: number | null;
    matchSmId?: number | null;
    payload?: unknown;
  }
): Promise<ResolvedXi> {
  const availability = await loadTeamAvailability(client, opts.teamSmId, opts.matchSmId);
  const unavailable = new Set(unavailablePlayerIds(availability));
  const overrides = await loadActiveOverrides(client, opts.teamSmId, opts.matchSmId);
  const lineupOverride = overrides.find((row) => row.kind === "lineup" && row.lineup_json);
  if (lineupOverride?.lineup_json && typeof lineupOverride.lineup_json === "object") {
    const rec = lineupOverride.lineup_json as {
      formation?: string;
      players?: ResolvedXiPlayer[];
    };
    if (rec.players && isValidXi(rec.players)) {
      return {
        source: "manual",
        sourceLabel: "Manually verified",
        formation: rec.formation ?? null,
        players: rec.players,
        unavailableReason: null,
      };
    }
  }

  let payload = opts.payload;
  if (payload == null && opts.matchSmId != null) {
    const { data } = await client
      .from("glpm_matches")
      .select("payload")
      .eq("sm_id", opts.matchSmId)
      .maybeSingle();
    payload = data?.payload ?? null;
  }
  const fixture = asFixture(payload);

  if (fixture && fixtureLineupConfirmed(fixture)) {
    const players = startersFromLineups(fixture.lineups, opts.teamSmId);
    if (isValidXi(players)) {
      return {
        source: "official",
        sourceLabel: "Official confirmed XI",
        formation: formationFromFixture(fixture, opts.teamSmId),
        players,
        unavailableReason: null,
      };
    }
  }

  if (fixture?.predictedLineups?.length) {
    const players = fromPredicted(fixture.predictedLineups, opts.teamSmId);
    if (isValidXi(players)) {
      return {
        source: "predicted",
        sourceLabel: "SportMonks predicted XI",
        formation: formationFromPredicted(fixture.predictedLineups, opts.teamSmId),
        players,
        unavailableReason: null,
      };
    }
  }

  const history = await loadHistoryPool(client, opts.teamSmId, opts.seasonId ?? null);
  const estimated = buildEstimatedXi({
    players: history.players,
    formations: history.formations,
    unavailablePlayerIds: unavailable,
  });
  if (estimated.ok) {
    return {
      source: "estimated",
      sourceLabel: "BeyondxG estimated XI",
      formation: estimated.formation,
      players: estimated.players.map((p) => ({
        playerSmId: p.playerSmId,
        playerName: p.playerName,
        bucket: p.bucket,
      })),
      unavailableReason: null,
    };
  }

  return {
    source: "unavailable",
    sourceLabel: "Unavailable",
    formation: null,
    players: [],
    unavailableReason: estimated.reason,
  };
}
