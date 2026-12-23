/**
 * Rebuild lineup history and availability from stored SportMonks fixture payloads.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import {
  persistFixtureAvailability,
  persistFixtureLineupHistory,
  persistFixturePlayerXg,
} from "@/lib/glpm/sportmonks/persistIdentityExtras";
import type { SmFixture } from "@/lib/sportmonks/types";

type Client = SupabaseClient<Database>;

export async function rebuildIdentityFromStoredPayloads(
  client: Client,
  opts?: { limit?: number }
): Promise<{ scanned: number; rebuilt: number }> {
  const limit = opts?.limit ?? 400;
  const { data, error } = await client
    .from("glpm_matches")
    .select("sm_id")
    .not("payload", "is", null)
    .not("home_score", "is", null)
    .not("away_score", "is", null)
    .order("kickoff_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  const ids = (data ?? []).map((row) => row.sm_id);
  let rebuilt = 0;
  for (let i = 0; i < ids.length; i += 20) {
    const chunk = ids.slice(i, i + 20);
    const { data: payloadRows, error: payloadError } = await client
      .from("glpm_matches")
      .select("sm_id,payload,stage_name,stage_sm_id,stage_type")
      .in("sm_id", chunk);
    if (payloadError) throw new Error(payloadError.message);
    for (const row of payloadRows ?? []) {
      if (!row.payload || typeof row.payload !== "object") continue;
      const fixture = row.payload as SmFixture;
      // Historical finished payloads fill lineup history and player xG.
      // Current availability comes from nearer-to-match refresh, not old fixtures.
      await persistFixtureLineupHistory(client, fixture);
      await persistFixturePlayerXg(client, fixture);
      const stageName = fixture.stage?.name ?? row.stage_name ?? null;
      const stageId = fixture.stage_id ?? fixture.stage?.id ?? row.stage_sm_id ?? null;
      const rawType = fixture.stage?.type;
      const stageType =
        (typeof rawType === "string"
          ? rawType
          : rawType?.name ?? rawType?.developer_name ?? null) ??
        row.stage_type ??
        null;
      if (stageName || stageId != null || stageType) {
        await client
          .from("glpm_matches")
          .update({
            stage_name: stageName,
            stage_sm_id: stageId,
            stage_type: stageType,
          })
          .eq("sm_id", row.sm_id);
      }
      rebuilt += 1;
    }
  }
  return { scanned: ids.length, rebuilt };
}

export async function rebuildAvailabilityFromUpcomingPayloads(
  client: Client,
  opts?: { limit?: number }
): Promise<{ scanned: number; rebuilt: number }> {
  const limit = opts?.limit ?? 120;
  const { data, error } = await client
    .from("glpm_matches")
    .select("sm_id")
    .not("payload", "is", null)
    .is("home_score", null)
    .gte("kickoff_at", new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString())
    .order("kickoff_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);
  const ids = (data ?? []).map((row) => row.sm_id);
  let rebuilt = 0;
  for (let i = 0; i < ids.length; i += 20) {
    const chunk = ids.slice(i, i + 20);
    const { data: payloadRows, error: payloadError } = await client
      .from("glpm_matches")
      .select("sm_id,payload")
      .in("sm_id", chunk);
    if (payloadError) throw new Error(payloadError.message);
    for (const row of payloadRows ?? []) {
      if (!row.payload || typeof row.payload !== "object") continue;
      await persistFixtureAvailability(client, row.payload as SmFixture);
      rebuilt += 1;
    }
  }
  return { scanned: ids.length, rebuilt };
}
