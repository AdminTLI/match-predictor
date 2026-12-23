import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";

type Client = SupabaseClient<Database>;

export type AvailabilityPlayer = {
  playerSmId: number;
  playerName: string | null;
  category: string | null;
  reason: string | null;
  startAt: string | null;
  endAt: string | null;
  source: string;
  retrievedAt: string | null;
  manual: boolean;
};

export type TeamAvailability = {
  teamSmId: number;
  published: boolean;
  retrievedAt: string | null;
  statusLabel: string;
  players: AvailabilityPlayer[];
};

function nowIso() {
  return new Date().toISOString();
}

async function loadPlayerNames(client: Client, ids: number[]): Promise<Map<number, string>> {
  const nameById = new Map<number, string>();
  const unique = [...new Set(ids.filter((id) => Number.isFinite(id)))];
  if (!unique.length) return nameById;
  const { data: playerRows } = await client
    .from("glpm_players")
    .select("sm_id,short_name,first_name,last_name")
    .in("sm_id", unique);
  for (const player of playerRows ?? []) {
    const name =
      player.short_name ||
      [player.first_name, player.last_name].filter(Boolean).join(" ") ||
      null;
    if (name) nameById.set(player.sm_id, name);
  }
  return nameById;
}

export async function loadActiveOverrides(
  client: Client,
  teamSmId: number,
  matchSmId?: number | null
) {
  try {
    const { data } = await client
      .from("glpm_availability_overrides")
      .select("*")
      .eq("team_sm_id", teamSmId)
      .is("expired_at", null)
      .gt("expires_at", nowIso());
    return (data ?? []).filter((row) => {
      if (matchSmId != null && row.match_sm_id != null && row.match_sm_id !== matchSmId) {
        return false;
      }
      return true;
    });
  } catch {
    return [];
  }
}

export async function loadTeamAvailability(
  client: Client,
  teamSmId: number,
  matchSmId?: number | null
): Promise<TeamAvailability> {
  let published = false;
  let retrievedAt: string | null = null;
  const players: AvailabilityPlayer[] = [];

  try {
    const { data: status } = await client
      .from("glpm_availability_feed_status")
      .select("published,retrieved_at,record_count")
      .eq("team_sm_id", teamSmId)
      .eq("source", "sportmonks")
      .maybeSingle();
    published = Boolean(status?.published);
    retrievedAt = status?.retrieved_at ?? null;

    if (published) {
      const { data } = await client
        .from("glpm_player_availability")
        .select("player_sm_id,category,reason,start_at,end_at,source,retrieved_at,payload")
        .eq("team_sm_id", teamSmId)
        .eq("source", "sportmonks");
      const missingNames = (data ?? [])
        .filter((row) => {
          const payload = row.payload as { player?: { display_name?: string; name?: string } } | null;
          return !(payload?.player?.display_name ?? payload?.player?.name);
        })
        .map((row) => row.player_sm_id);
      const nameById = await loadPlayerNames(client, missingNames);
      for (const row of data ?? []) {
        const payload = row.payload as { player?: { display_name?: string; name?: string } } | null;
        players.push({
          playerSmId: row.player_sm_id,
          playerName:
            payload?.player?.display_name ??
            payload?.player?.name ??
            nameById.get(row.player_sm_id) ??
            null,
          category: row.category,
          reason: row.reason,
          startAt: row.start_at,
          endAt: row.end_at,
          source: row.source,
          retrievedAt: row.retrieved_at,
          manual: false,
        });
      }
    }
  } catch {
    published = false;
  }

  const overrides = await loadActiveOverrides(client, teamSmId, matchSmId);
  const overrideIds = overrides
    .filter((row) => row.kind === "availability" && row.player_sm_id != null)
    .map((row) => row.player_sm_id as number);
  const overrideNames = await loadPlayerNames(client, overrideIds);
  for (const row of overrides) {
    if (row.kind !== "availability" || row.player_sm_id == null) continue;
    players.push({
      playerSmId: row.player_sm_id,
      playerName: overrideNames.get(row.player_sm_id) ?? null,
      category: row.status ?? "unavailable",
      reason: row.note,
      startAt: row.created_at,
      endAt: row.expires_at,
      source: "manual",
      retrievedAt: row.created_at,
      manual: true,
    });
    published = true;
  }

  const statusLabel = published
    ? players.length
      ? `${players.length} unavailable`
      : "No current absences published"
    : "Unknown / not published";

  return { teamSmId, published, retrievedAt, statusLabel, players };
}

export function unavailablePlayerIds(availability: TeamAvailability): number[] {
  return availability.players.map((p) => p.playerSmId);
}

export function hasAbsenceInSquad(
  availability: TeamAvailability,
  squadPlayerIds: Iterable<number>
): boolean {
  if (!availability.published) return false;
  const squad = new Set(squadPlayerIds);
  return availability.players.some((p) => squad.has(p.playerSmId));
}
