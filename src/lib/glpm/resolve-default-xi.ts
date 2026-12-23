import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { loadActiveOverrides, loadTeamAvailability, unavailablePlayerIds } from "@/lib/glpm/availability";
import { buildEstimatedXi, type EstimatedXiPlayer } from "@/lib/glpm/estimated-xi";
import { fixtureLineupConfirmed } from "@/lib/glpm/sportmonks/persistIdentityExtras";
import { detailedRoleLabel } from "@/lib/glpm/lineup-pitch";
import { lineupPositionBucket, type LineupBucket } from "@/lib/glpm/lineup-positions";
import { loadRegularSeasonMatchIds } from "@/lib/glpm/load-regular-season-matches";
import type { SmFixture, SmLineup, SmPredictedLineup } from "@/lib/sportmonks/types";

type Client = SupabaseClient<Database>;

export type ResolvedXiPlayer = {
  playerSmId: number;
  playerName: string;
  bucket: LineupBucket;
  jerseyNumber?: number | null;
  formationField?: string | null;
  formationPosition?: number | null;
  detailedPositionId?: number | null;
  roleLabel?: string | null;
};

export type ResolvedXi = {
  source: "official" | "predicted" | "estimated" | "unavailable" | "custom" | "manual";
  sourceLabel: string;
  formation: string | null;
  players: ResolvedXiPlayer[];
  unavailableReason: string | null;
};

/** How the starting XI should be chosen for a given surface. */
export type XiResolveMode = "default" | "official" | "predicted" | "cx" | "display";

function asFixture(payload: unknown): SmFixture | null {
  if (!payload || typeof payload !== "object") return null;
  const fixture = payload as SmFixture;
  if (!fixture.predictedLineups?.length && fixture.predictedlineups?.length) {
    return { ...fixture, predictedLineups: fixture.predictedlineups };
  }
  return fixture;
}

export function predictedLineupsFromFixture(fixture: SmFixture | null | undefined): SmPredictedLineup[] {
  if (!fixture) return [];
  if (fixture.predictedLineups?.length) return fixture.predictedLineups;
  return fixture.predictedlineups ?? [];
}

function slotFields(row: {
  jersey_number?: number | null;
  formation_field?: string | null;
  formation_position?: number | null;
  detailed_position_id?: number | null;
  position_id?: number | null;
  detailedposition?: { id?: number; name?: string } | null;
  detailedPosition?: { id?: number; name?: string } | null;
}): Pick<
  ResolvedXiPlayer,
  "jerseyNumber" | "formationField" | "formationPosition" | "detailedPositionId" | "roleLabel"
> {
  const detailedPositionId =
    row.detailed_position_id ??
    row.detailedposition?.id ??
    row.detailedPosition?.id ??
    (row.position_id != null && row.position_id >= 148 ? row.position_id : null);
  const roleLabel =
    row.detailedposition?.name ??
    row.detailedPosition?.name ??
    detailedRoleLabel(detailedPositionId);
  return {
    jerseyNumber: row.jersey_number ?? null,
    formationField: row.formation_field ?? null,
    formationPosition: row.formation_position ?? null,
    detailedPositionId,
    roleLabel,
  };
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
      ...slotFields(row),
    });
  }
  return out;
}

function fromPredicted(rows: SmPredictedLineup[] | undefined, teamId: number): ResolvedXiPlayer[] {
  const out: ResolvedXiPlayer[] = [];
  for (const row of rows ?? []) {
    if (row.team_id !== teamId) continue;
    if (row.formation_field == null && row.type_id != null && row.type_id !== 11 && row.type_id !== 111384) {
      continue;
    }
    const playerSmId = row.player_id ?? row.player?.id;
    const bucket = lineupPositionBucket({
      position_id: row.detailed_position_id ?? row.position_id ?? null,
    });
    if (playerSmId == null || !bucket) continue;
    out.push({
      playerSmId,
      playerName: row.player_name ?? row.player?.display_name ?? `Player ${playerSmId}`,
      bucket,
      ...slotFields(row),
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

export function isValidXi(players: ResolvedXiPlayer[]): boolean {
  if (players.length !== 11) return false;
  if (new Set(players.map((p) => p.playerSmId)).size !== 11) return false;
  return players.filter((p) => p.bucket === "GK").length === 1;
}

export function isPreferredCxXi(xi: ResolvedXi | null | undefined): boolean {
  if (!xi) return false;
  return (xi.source === "official" || xi.source === "predicted") && isValidXi(xi.players);
}

function unavailableXi(reason: string): ResolvedXi {
  return {
    source: "unavailable",
    sourceLabel: "Unavailable",
    formation: null,
    players: [],
    unavailableReason: reason,
  };
}

export function officialXiFromFixture(fixture: SmFixture | null, teamId: number): ResolvedXi | null {
  if (!fixture || !fixtureLineupConfirmed(fixture)) return null;
  const players = startersFromLineups(fixture.lineups, teamId);
  if (!isValidXi(players)) return null;
  return {
    source: "official",
    sourceLabel: "Official confirmed XI",
    formation: formationFromFixture(fixture, teamId),
    players,
    unavailableReason: null,
  };
}

export function predictedXiFromFixture(fixture: SmFixture | null, teamId: number): ResolvedXi | null {
  const predicted = predictedLineupsFromFixture(fixture);
  if (!predicted.length) return null;
  const players = fromPredicted(predicted, teamId);
  if (!isValidXi(players)) return null;
  return {
    source: "predicted",
    sourceLabel: "Predicted XI",
    formation:
      formationFromPredicted(predicted, teamId) ??
      (fixture ? formationFromFixture(fixture, teamId) : null),
    players,
    unavailableReason: null,
  };
}

async function loadHistoryPool(
  client: Client,
  teamSmId: number,
  seasonId: number | null,
  beforeKickoffIso?: string | null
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
      if (beforeKickoffIso) q = q.lt("kickoff_at", beforeKickoffIso);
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

async function loadFixturePayload(
  client: Client,
  matchSmId: number | null | undefined,
  payload: unknown
): Promise<unknown> {
  if (payload != null || matchSmId == null) return payload ?? null;
  const { data } = await client
    .from("glpm_matches")
    .select("payload")
    .eq("sm_id", matchSmId)
    .maybeSingle();
  return data?.payload ?? null;
}

async function resolveManualXi(
  client: Client,
  teamSmId: number,
  matchSmId?: number | null
): Promise<ResolvedXi | null> {
  const overrides = await loadActiveOverrides(client, teamSmId, matchSmId);
  const lineupOverride = overrides.find((row) => row.kind === "lineup" && row.lineup_json);
  if (!lineupOverride?.lineup_json || typeof lineupOverride.lineup_json !== "object") {
    return null;
  }
  const rec = lineupOverride.lineup_json as {
    formation?: string;
    players?: ResolvedXiPlayer[];
  };
  if (!rec.players || !isValidXi(rec.players)) return null;
  return {
    source: "manual",
    sourceLabel: "Manually verified",
    formation: rec.formation ?? null,
    players: rec.players,
    unavailableReason: null,
  };
}

async function resolveEstimatedXi(
  client: Client,
  opts: {
    teamSmId: number;
    seasonId?: number | null;
    matchSmId?: number | null;
    beforeKickoffIso?: string | null;
  }
): Promise<ResolvedXi> {
  const availability = await loadTeamAvailability(client, opts.teamSmId, opts.matchSmId);
  const unavailable = new Set(unavailablePlayerIds(availability));
  const history = await loadHistoryPool(
    client,
    opts.teamSmId,
    opts.seasonId ?? null,
    opts.beforeKickoffIso
  );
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
  return unavailableXi(estimated.reason);
}

export async function resolveTeamDefaultXi(
  client: Client,
  opts: {
    teamSmId: number;
    seasonId?: number | null;
    matchSmId?: number | null;
    payload?: unknown;
    mode?: XiResolveMode;
    allowManual?: boolean;
    beforeKickoffIso?: string | null;
  }
): Promise<ResolvedXi> {
  const mode = opts.mode ?? "default";
  const allowManual = opts.allowManual ?? (mode === "default" || mode === "display");

  if (allowManual) {
    const manual = await resolveManualXi(client, opts.teamSmId, opts.matchSmId);
    if (manual) return manual;
  }

  const payload = await loadFixturePayload(client, opts.matchSmId, opts.payload);
  const fixture = asFixture(payload);
  const official = officialXiFromFixture(fixture, opts.teamSmId);
  const predicted = predictedXiFromFixture(fixture, opts.teamSmId);

  if (mode === "official") {
    return official ?? unavailableXi("Official XI is not confirmed");
  }
  if (mode === "predicted") {
    return predicted ?? unavailableXi("Predicted XI is unavailable");
  }
  if (mode === "cx") {
    if (official) return official;
    if (predicted) return predicted;
    return unavailableXi("Predicted XI is unavailable");
  }

  if (official) return official;
  if (predicted) return predicted;
  return resolveEstimatedXi(client, opts);
}

/** Pitch fallback when the preferred Base or CX XI is missing. */
export async function resolveTeamDisplayXi(
  client: Client,
  opts: {
    teamSmId: number;
    seasonId?: number | null;
    matchSmId?: number | null;
    payload?: unknown;
    beforeKickoffIso?: string | null;
  }
): Promise<ResolvedXi> {
  return resolveTeamDefaultXi(client, { ...opts, mode: "display", allowManual: true });
}
