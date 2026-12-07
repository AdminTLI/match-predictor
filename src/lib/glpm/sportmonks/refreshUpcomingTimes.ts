/**
 * Lightweight kickoff/date refresh for the next week of GLPM fixtures.
 *
 * Full schedule ingest only runs weekly, and morning sync only loads yesterday +
 * today, so TV-time moves (Sunday lunch -> Monday evening) stayed stale on home.
 *
 * Also reconciles DB fixtures that still sit inside the window but no longer
 * appear in SportMonks `between` results (postponed out of the slate). Without
 * that pass, phantom kickoffs keep feeding /value and odds matching.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../supabase";
import { tryCreateServiceClient } from "../../supabase";
import {
  createSportmonksClient,
  DEFAULT_GLPM_LEAGUE_IDS,
  type SportmonksClient,
} from "../../sportmonks/client";
import type { SmFixture } from "../../sportmonks/types";
import {
  addCalendarDays,
  formatDateInTimeZone,
  resolveMatchdayTimeZone,
  resolveSportmonksKickoff,
} from "./matchday";
import { ingestFixturePayloads } from "./ingestFixturesBatch";

type Client = SupabaseClient<Database>;

/** Enough for cards + kickoff; avoids overwriting stats-heavy payloads on known matches. */
const KICKOFF_INCLUDE = "participants;state;venue;season;league;round;scores";

export type RefreshUpcomingTimesOptions = {
  timeZone?: string;
  /** Inclusive start YYYY-MM-DD (SportMonks calendar). */
  startYmd?: string;
  /** Inclusive end YYYY-MM-DD. */
  endYmd?: string;
  leagueIds?: number[];
  dryRun?: boolean;
  client?: SportmonksClient;
  supabase?: Client;
};

export type RefreshUpcomingTimesSummary = {
  startYmd: string;
  endYmd: string;
  fetched: number;
  updated: number;
  unchanged: number;
  /** DB fixtures in-window missing from SportMonks between - re-fetched by id. */
  reconciled: number;
  ingested: number;
  failed: number;
  errors: string[];
};

function requireSupabase(existing?: Client): Client {
  const sb = existing ?? tryCreateServiceClient();
  if (!sb) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
  return sb;
}

function statusFromFixture(fixture: SmFixture): string | null {
  return fixture.state?.name ?? fixture.state?.short_name ?? null;
}

function stateIdFromFixture(fixture: SmFixture): number | null {
  return fixture.state_id ?? fixture.state?.id ?? null;
}

function kickoffKey(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : iso;
}

export async function refreshUpcomingFixtureTimes(
  options: RefreshUpcomingTimesOptions = {}
): Promise<RefreshUpcomingTimesSummary> {
  const timeZone = resolveMatchdayTimeZone(options.timeZone);
  const startYmd =
    options.startYmd ?? formatDateInTimeZone(new Date(), timeZone);
  const endYmd = options.endYmd ?? addCalendarDays(startYmd, 8);
  const leagueIds = options.leagueIds ?? DEFAULT_GLPM_LEAGUE_IDS;
  const dryRun = Boolean(options.dryRun);
  const sm = options.client ?? createSportmonksClient();
  const supabase = requireSupabase(options.supabase);

  const fixtures = await sm.getFixturesBetween(startYmd, endYmd, {
    leagueIds,
    include: KICKOFF_INCLUDE,
  });
  const unique = new Map<number, SmFixture>();
  for (const f of fixtures) unique.set(f.id, f);
  const list = [...unique.values()];

  const summary: RefreshUpcomingTimesSummary = {
    startYmd,
    endYmd,
    fetched: list.length,
    updated: 0,
    unchanged: 0,
    reconciled: 0,
    ingested: 0,
    failed: 0,
    errors: [],
  };

  const smById = new Map(list.map((f) => [f.id, f]));
  const nowIso = new Date().toISOString();

  // DB fixtures that still claim a kickoff inside this window (including ghosts
  // postponed out of SportMonks' between response).
  const windowStartIso = `${startYmd}T00:00:00.000Z`;
  const windowEndIso = `${addCalendarDays(endYmd, 1)}T00:00:00.000Z`;
  const { data: dbWindowRows, error: dbWindowErr } = await supabase
    .from("glpm_matches")
    .select("sm_id,match_date,kickoff_at,status,state_id,league_sm_id")
    .in("league_sm_id", leagueIds)
    .gte("kickoff_at", windowStartIso)
    .lt("kickoff_at", windowEndIso)
    .limit(500);
  if (dbWindowErr) {
    throw new Error(`load window matches for kickoff refresh failed: ${dbWindowErr.message}`);
  }

  const existing = new Map((dbWindowRows ?? []).map((row) => [row.sm_id, row]));
  const missing: SmFixture[] = [];

  async function applyFixtureUpdate(
    fixture: SmFixture,
    prev:
      | {
          sm_id: number;
          match_date: string | null;
          kickoff_at: string | null;
          status: string | null;
          state_id: number | null;
        }
      | undefined,
    asReconcile: boolean
  ) {
    if (!prev) {
      missing.push(fixture);
      return;
    }

    const kick = resolveSportmonksKickoff(fixture);
    const nextStatus = statusFromFixture(fixture);
    const nextStateId = stateIdFromFixture(fixture);
    const kickoffChanged =
      kickoffKey(prev.kickoff_at) !== kickoffKey(kick.kickoffAt);
    const dateChanged = (prev.match_date ?? null) !== (kick.matchDate ?? null);
    const statusChanged = nextStatus != null && nextStatus !== prev.status;
    const stateChanged = nextStateId != null && nextStateId !== prev.state_id;
    if (!kickoffChanged && !dateChanged && !statusChanged && !stateChanged) {
      summary.unchanged += 1;
      return;
    }

    if (dryRun) {
      summary.updated += 1;
      if (asReconcile) summary.reconciled += 1;
      return;
    }

    const { error } = await supabase
      .from("glpm_matches")
      .update({
        match_date: kick.matchDate,
        kickoff_at: kick.kickoffAt,
        ...(nextStatus != null ? { status: nextStatus } : {}),
        ...(nextStateId != null ? { state_id: nextStateId } : {}),
        synced_at: nowIso,
      })
      .eq("sm_id", fixture.id);
    if (error) {
      summary.failed += 1;
      summary.errors.push(`fixture ${fixture.id}: ${error.message}`);
      return;
    }
    summary.updated += 1;
    if (asReconcile) summary.reconciled += 1;
  }

  for (const fixture of list) {
    await applyFixtureUpdate(fixture, existing.get(fixture.id), false);
  }

  // Ghosts: still in our window, absent from SportMonks between -> fetch by id.
  const ghostIds = [...existing.keys()].filter((id) => !smById.has(id));
  for (let i = 0; i < ghostIds.length; i += 50) {
    const chunk = ghostIds.slice(i, i + 50);
    try {
      const res = await sm.getFixturesMulti(chunk, KICKOFF_INCLUDE);
      const payloads = Array.isArray(res.data) ? res.data : [];
      const got = new Map<number, SmFixture>();
      for (const f of payloads) {
        if (f && typeof f.id === "number") got.set(f.id, f);
      }
      for (const id of chunk) {
        const fixture = got.get(id);
        if (!fixture) {
          summary.errors.push(
            `fixture ${id}: missing from SportMonks multi refresh (stale window row)`
          );
          continue;
        }
        await applyFixtureUpdate(fixture, existing.get(id), true);
      }
    } catch (err) {
      summary.failed += chunk.length;
      summary.errors.push(
        `reconcile multi ${chunk.join(",")}: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  if (missing.length) {
    const ingest = await ingestFixturePayloads(supabase, missing, {
      buildFeatures: false,
      dryRun,
    });
    summary.ingested = ingest.ok + ingest.flagged;
    summary.failed += ingest.failed;
    summary.errors.push(...ingest.errors);
  }

  return summary;
}
