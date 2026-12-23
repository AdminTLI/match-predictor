/**
 * Nearer-to-match refresh for injuries and predicted lineups.
 * Empty SportMonks feeds are stored as unpublished.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { persistFixtureAvailability } from "@/lib/glpm/sportmonks/persistIdentityExtras";
import { snapshotUpcomingFixtureWeather } from "@/lib/glpm/weather-snapshot";
import { ingestFixturePayloads } from "@/lib/glpm/sportmonks/ingestFixturesBatch";
import {
  createSportmonksClient,
  PLAN_FIXTURE_INCLUDE,
  type SportmonksClient,
} from "@/lib/sportmonks/client";
import { chunkIds } from "@/lib/sportmonks/constants";
import type { SmFixture } from "@/lib/sportmonks/types";

type Client = SupabaseClient<Database>;

const NEAR_INCLUDE = [
  PLAN_FIXTURE_INCLUDE,
  "sidelined.sideline",
  "sidelined.player",
  "sidelined.type",
  "predictedLineups",
  "metadata",
].join(";");

export async function refreshNearMatchAvailability(opts: {
  supabase: Client;
  client?: SportmonksClient;
  withinHours?: number;
  dryRun?: boolean;
}): Promise<{ fixtures: number; notes: string[] }> {
  const notes: string[] = [];
  const sm = opts.client ?? createSportmonksClient();
  const withinHours = opts.withinHours ?? 96;
  const now = Date.now();
  const until = new Date(now + withinHours * 60 * 60 * 1000).toISOString();
  const { data: upcoming } = await opts.supabase
    .from("glpm_matches")
    .select("sm_id")
    .is("home_score", null)
    .gte("kickoff_at", new Date(now - 3 * 60 * 60 * 1000).toISOString())
    .lte("kickoff_at", until)
    .order("kickoff_at", { ascending: true })
    .limit(80);

  const ids = (upcoming ?? []).map((m) => m.sm_id);
  if (!ids.length) return { fixtures: 0, notes: ["No fixtures inside the near-match window"] };
  if (opts.dryRun) return { fixtures: ids.length, notes: ["dry run"] };

  const pulled: SmFixture[] = [];
  for (const chunk of chunkIds(ids, 50)) {
    const res = await sm.getFixturesMulti(chunk, NEAR_INCLUDE);
    pulled.push(...(Array.isArray(res.data) ? res.data : []));
  }

  await ingestFixturePayloads(opts.supabase, pulled, {
    client: sm,
    buildFeatures: false,
    skipExpectedXg: true,
  });
  for (const fixture of pulled) {
    await persistFixtureAvailability(opts.supabase, fixture);
  }
  notes.push(`Refreshed availability for ${pulled.length} fixtures`);
  try {
    const weather = await snapshotUpcomingFixtureWeather(opts.supabase, { withinHours });
    notes.push(`Stored ${weather.stored} kickoff weather snapshots`);
  } catch (error) {
    notes.push(
      `Weather snapshot failed: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  return { fixtures: pulled.length, notes };
}
