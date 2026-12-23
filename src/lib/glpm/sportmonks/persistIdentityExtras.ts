/**
 * Persist availability, lineup history, and player xG from a SportMonks fixture.
 * Missing tables must not fail the core match ingest.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { lineupPositionBucket } from "@/lib/glpm/lineup-positions";
import { isRegularSeasonMatch } from "@/lib/glpm/regular-season";
import { parseStatValue, SM_STAT_TYPE } from "@/lib/sportmonks/statTypes";
import type { SmFixture, SmLineup, SmSidelined } from "@/lib/sportmonks/types";

type Client = SupabaseClient<Database>;

const LINEUP_STARTING = 11;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function isoOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : value;
}

export function fixtureLineupConfirmed(fixture: SmFixture): boolean {
  for (const row of fixture.metadata ?? []) {
    const name = `${row.type?.developer_name ?? ""} ${row.type?.name ?? ""}`.toLowerCase();
    const isConfirmMeta =
      row.type_id === 572 || (name.includes("lineup") && name.includes("confirm"));
    if (!isConfirmMeta) continue;
    const raw = row.values ?? row.value;
    if (raw === true || raw === 1 || raw === "true" || raw === "1") return true;
    const rec = asRecord(raw);
    if (rec && (rec.confirmed === true || rec.lineup_confirmed === true)) return true;
  }
  return false;
}

function formationForTeam(fixture: SmFixture, teamId: number): string | null {
  for (const row of fixture.formations ?? []) {
    const rec = asRecord(row);
    if (!rec) continue;
    const participant = Number(rec.participant_id ?? rec.team_id);
    if (participant !== teamId) continue;
    const formation = rec.formation;
    if (typeof formation === "string" && formation.trim()) return formation.trim();
  }
  return null;
}

function sidelinedPlayerId(row: SmSidelined): number | null {
  const id = row.player_id ?? row.sideline?.player_id ?? row.player?.id ?? null;
  return id != null && Number.isFinite(Number(id)) ? Number(id) : null;
}

function sidelinedTeamId(row: SmSidelined, fallback: number | null): number | null {
  const id =
    row.team_id ??
    row.participant_id ??
    row.sideline?.team_id ??
    (row.sideline as { participant_id?: number } | undefined)?.participant_id ??
    fallback;
  return id != null && Number.isFinite(Number(id)) ? Number(id) : null;
}

async function safeWrite(label: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (err) {
    console.warn(`[identity-extras] ${label}`, err instanceof Error ? err.message : err);
  }
}

export async function persistFixtureAvailability(
  supabase: Client,
  fixture: SmFixture
): Promise<void> {
  const teams = (fixture.participants ?? [])
    .map((p) => p.id)
    .filter((id): id is number => Number.isFinite(id));
  if (!teams.length) return;

  const retrievedAt = new Date().toISOString();
  const seasonId = fixture.season_id ?? fixture.season?.id ?? null;
  const rows = fixture.sidelined ?? [];
  const published = Array.isArray(fixture.sidelined) && rows.length > 0;

  await safeWrite("availability", async () => {
    for (const teamId of teams) {
      const teamRows = rows.filter((row) => sidelinedTeamId(row, null) === teamId);
      const mapped = teamRows
        .map((row) => {
          const playerId = sidelinedPlayerId(row);
          if (playerId == null) return null;
          const sideline = row.sideline;
          return {
            team_sm_id: teamId,
            player_sm_id: playerId,
            fixture_sm_id: fixture.id,
            season_id: seasonId,
            source: "sportmonks",
            category: row.category ?? sideline?.category ?? row.type?.name ?? sideline?.type?.name ?? null,
            reason: row.type?.name ?? sideline?.type?.name ?? row.category ?? null,
            start_at: isoOrNull(row.start_date ?? sideline?.start_date ?? null),
            end_at: isoOrNull(row.end_date ?? sideline?.end_date ?? null),
            completed: row.completed ?? sideline?.completed ?? null,
            retrieved_at: retrievedAt,
            payload: row,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row != null);

      await supabase.from("glpm_availability_feed_status").upsert(
        {
          team_sm_id: teamId,
          fixture_sm_id: fixture.id,
          season_id: seasonId,
          published,
          record_count: published ? mapped.length : 0,
          retrieved_at: retrievedAt,
          source: "sportmonks",
        },
        { onConflict: "team_sm_id,source" }
      );

      if (!published) {
        // Empty feed during a break means not published yet, not a fully fit squad.
        continue;
      }

      const nested = teamRows.some((row) => row.player || row.sideline || row.type);
      if (!nested) {
        const { data: existing } = await supabase
          .from("glpm_player_availability")
          .select("payload")
          .eq("team_sm_id", teamId)
          .eq("source", "sportmonks")
          .limit(1);
        const existingNested = (existing ?? []).some((row) => {
          const payload = row.payload as { player?: unknown; sideline?: unknown; type?: unknown } | null;
          return Boolean(payload?.player || payload?.sideline || payload?.type);
        });
        if (existingNested) continue;
      }

      await supabase
        .from("glpm_player_availability")
        .delete()
        .eq("team_sm_id", teamId)
        .eq("source", "sportmonks");
      if (mapped.length) {
        const { error } = await supabase.from("glpm_player_availability").insert(mapped);
        if (error) throw new Error(error.message);
      }
    }
  });
}

export async function persistFixtureLineupHistory(
  supabase: Client,
  fixture: SmFixture
): Promise<void> {
  const finished =
    fixture.scores?.some((s) => s.description === "CURRENT" || s.score?.goals != null) ||
    /ft|finished|aet|pen/i.test(String(fixture.state?.short_name ?? fixture.state?.name ?? ""));
  if (!finished) return;
  if (
    !isRegularSeasonMatch({
      stage_name: fixture.stage?.name ?? null,
      payload: fixture,
    })
  ) {
    return;
  }

  const confirmed = fixtureLineupConfirmed(fixture);
  const kickoff = fixture.starting_at_timestamp
    ? new Date(fixture.starting_at_timestamp * 1000).toISOString()
    : fixture.starting_at ?? null;
  const seasonId = fixture.season_id ?? fixture.season?.id ?? null;
  const inserts: Array<Database["public"]["Tables"]["glpm_match_lineup_history"]["Insert"]> = [];

  for (const lineup of fixture.lineups ?? []) {
    const playerId = lineup.player_id ?? lineup.player?.id;
    const teamId = lineup.team_id;
    if (playerId == null || teamId == null) continue;
    const started = lineup.type_id === LINEUP_STARTING;
    inserts.push({
      match_sm_id: fixture.id,
      team_sm_id: teamId,
      season_id: seasonId,
      player_sm_id: playerId,
      player_name: lineup.player_name ?? lineup.player?.display_name ?? null,
      position_id: lineup.position_id ?? lineup.position?.id ?? null,
      position_bucket: lineupPositionBucket(lineup),
      jersey_number: lineup.jersey_number ?? null,
      started,
      minutes: lineupMinutes(lineup),
      formation: formationForTeam(fixture, teamId),
      lineup_confirmed: confirmed,
      kickoff_at: kickoff,
      source: "sportmonks",
      retrieved_at: new Date().toISOString(),
    });
  }

  if (!inserts.length) return;
  await safeWrite("lineup-history", async () => {
    const { error } = await supabase
      .from("glpm_match_lineup_history")
      .upsert(inserts, { onConflict: "match_sm_id,team_sm_id,player_sm_id" });
    if (error) throw new Error(error.message);
  });
}

function lineupMinutes(lineup: SmLineup): number | null {
  if (lineup.minutes != null && Number.isFinite(lineup.minutes)) return lineup.minutes;
  for (const detail of lineup.details ?? []) {
    if (detail.type_id !== 119) continue;
    return parseStatValue(detail.data?.value ?? detail.value);
  }
  return null;
}

function playerXgFromLineup(lineup: SmLineup): number | null {
  const rec = lineup as SmLineup & {
    xGLineup?: Array<{ type_id?: number; data?: { value?: unknown }; value?: unknown }>;
    xglineup?: Array<{ type_id?: number; data?: { value?: unknown }; value?: unknown }>;
  };
  for (const row of rec.xGLineup ?? rec.xglineup ?? []) {
    if (Number(row.type_id) !== SM_STAT_TYPE.EXPECTED_GOALS) continue;
    return parseStatValue(row.data?.value ?? row.value);
  }
  for (const detail of lineup.details ?? []) {
    if (detail.type_id !== SM_STAT_TYPE.EXPECTED_GOALS) continue;
    return parseStatValue(detail.data?.value ?? detail.value);
  }
  return null;
}

export async function persistFixturePlayerXg(
  supabase: Client,
  fixture: SmFixture
): Promise<void> {
  if (
    !isRegularSeasonMatch({
      stage_name: fixture.stage?.name ?? null,
      payload: fixture,
    })
  ) {
    return;
  }
  const seasonId = fixture.season_id ?? fixture.season?.id ?? null;
  const rows: Array<Database["public"]["Tables"]["glpm_player_match_xg"]["Insert"]> = [];
  for (const lineup of fixture.lineups ?? []) {
    const playerId = lineup.player_id ?? lineup.player?.id;
    if (playerId == null) continue;
    const xg = playerXgFromLineup(lineup);
    if (xg == null) continue;
    rows.push({
      match_sm_id: fixture.id,
      player_sm_id: playerId,
      team_sm_id: lineup.team_id ?? null,
      season_id: seasonId,
      xg,
      minutes: lineupMinutes(lineup),
      source: "sportmonks",
      retrieved_at: new Date().toISOString(),
      payload: { type_id: SM_STAT_TYPE.EXPECTED_GOALS },
    });
  }
  if (!rows.length) return;
  await safeWrite("player-xg", async () => {
    const { error } = await supabase
      .from("glpm_player_match_xg")
      .upsert(rows, { onConflict: "match_sm_id,player_sm_id,source" });
    if (error) throw new Error(error.message);
  });
}

export async function persistFixtureIdentityExtras(
  supabase: Client,
  fixture: SmFixture
): Promise<void> {
  await persistFixtureAvailability(supabase, fixture);
  await persistFixtureLineupHistory(supabase, fixture);
  await persistFixturePlayerXg(supabase, fixture);
}
