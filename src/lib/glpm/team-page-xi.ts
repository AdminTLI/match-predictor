import { fixtureLineupConfirmed } from "@/lib/glpm/sportmonks/persistIdentityExtras";
import { detailedRoleLabel } from "@/lib/glpm/lineup-pitch";
import { lineupPositionBucket, type LineupBucket } from "@/lib/glpm/lineup-positions";
import {
  isValidXi,
  officialXiFromFixture,
  type ResolvedXi,
  type ResolvedXiPlayer,
} from "@/lib/glpm/resolve-default-xi";
import type { SmFixture, SmLineup } from "@/lib/sportmonks/types";

const LINEUP_STARTING = 11;

function asFixture(payload: unknown): SmFixture | null {
  if (!payload || typeof payload !== "object") return null;
  return payload as SmFixture;
}

function slotFields(row: SmLineup): Pick<
  ResolvedXiPlayer,
  "jerseyNumber" | "formationField" | "formationPosition" | "detailedPositionId" | "roleLabel"
> {
  const detailedPositionId =
    row.detailed_position_id ??
    row.detailedposition?.id ??
    row.detailedPosition?.id ??
    (row.position_id != null && row.position_id >= 148 ? row.position_id : null);
  return {
    jerseyNumber: row.jersey_number ?? null,
    formationField: row.formation_field ?? null,
    formationPosition: row.formation_position ?? null,
    detailedPositionId,
    roleLabel:
      row.detailedposition?.name ??
      row.detailedPosition?.name ??
      detailedRoleLabel(detailedPositionId),
  };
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

function playerFromLineup(row: SmLineup): ResolvedXiPlayer | null {
  const playerSmId = row.player_id ?? row.player?.id;
  const bucket = lineupPositionBucket(row);
  if (playerSmId == null || !bucket) return null;
  return {
    playerSmId,
    playerName: row.player_name ?? row.player?.display_name ?? `Player ${playerSmId}`,
    bucket,
    ...slotFields(row),
  };
}

export function startersFromFixture(fixture: SmFixture, teamId: number): ResolvedXiPlayer[] {
  const out: ResolvedXiPlayer[] = [];
  for (const row of fixture.lineups ?? []) {
    if (row.team_id !== teamId || row.type_id !== LINEUP_STARTING) continue;
    const player = playerFromLineup(row);
    if (player) out.push(player);
  }
  return out;
}

export function benchFromFixture(fixture: SmFixture | null, teamId: number): ResolvedXiPlayer[] {
  if (!fixture) return [];
  const out: ResolvedXiPlayer[] = [];
  for (const row of fixture.lineups ?? []) {
    if (row.team_id !== teamId || row.type_id === LINEUP_STARTING) continue;
    const player = playerFromLineup(row);
    if (player) out.push(player);
  }
  return out;
}

/**
 * Last finished match XI. Uses confirmed official XI when available, otherwise
 * the starters that actually played.
 */
export function lastPlayedXiFromFixture(
  payload: unknown,
  teamId: number
): ResolvedXi | null {
  const fixture = asFixture(payload);
  if (!fixture) return null;
  const official = officialXiFromFixture(fixture, teamId);
  if (official) {
    return { ...official, sourceLabel: "Official XI" };
  }
  const players = startersFromFixture(fixture, teamId);
  if (!isValidXi(players) && players.length !== 11) {
    if (players.length < 8) return null;
  }
  if (!players.length) return null;
  return {
    source: fixtureLineupConfirmed(fixture) ? "official" : "official",
    sourceLabel: "Official XI",
    formation: formationFromFixture(fixture, teamId),
    players,
    unavailableReason: null,
  };
}

export function lastPlayedXiFromHistory(
  rows: Array<{
    player_sm_id: number;
    player_name: string | null;
    position_bucket: string | null;
    jersey_number: number | null;
    started: boolean;
    formation: string | null;
  }>
): { xi: ResolvedXi; bench: ResolvedXiPlayer[] } | null {
  const starters: ResolvedXiPlayer[] = [];
  const bench: ResolvedXiPlayer[] = [];
  let formation: string | null = null;
  for (const row of rows) {
    const bucket = row.position_bucket as LineupBucket | null;
    if (!bucket) continue;
    if (row.formation) formation = row.formation;
    const player: ResolvedXiPlayer = {
      playerSmId: row.player_sm_id,
      playerName: row.player_name ?? `Player ${row.player_sm_id}`,
      bucket,
      jerseyNumber: row.jersey_number,
    };
    if (row.started) starters.push(player);
    else bench.push(player);
  }
  if (starters.length < 8) return null;
  return {
    xi: {
      source: "official",
      sourceLabel: "Official XI",
      formation,
      players: starters,
      unavailableReason: null,
    },
    bench,
  };
}

export function nextMatchSourceLabel(xi: ResolvedXi): string {
  if (xi.source === "official") return "Official";
  if (xi.source === "predicted") return "Predicted";
  if (xi.source === "estimated") return "Estimated";
  if (xi.source === "manual") return "Manually verified";
  return xi.sourceLabel;
}
