/**
 * Re-ingest recent finished matches that still lack SportMonks provider team xG.
 *
 * Used by daily cron (morning / results / night refresh) so every product
 * league permanently saves type-5304 Expected Goals for matches that finished
 * in the last ~24 hours (today + yesterday) once SportMonks publishes them.
 *
 * Historical proxy rows are left alone until SM returns data; provider overlays
 * (xgscore / understat / sportmonks) are never targeted.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../supabase";
import {
  chunkIds,
  DEFAULT_GLPM_LEAGUE_IDS,
  DEFAULT_GLPM_SEASON_IDS_2026_27,
} from "../../sportmonks/constants";
import {
  createSportmonksClient,
  type SportmonksClient,
} from "../../sportmonks/client";
import { isProviderXgRow } from "../layer1/sportmonks/upsertFixture";
import { ingestFixturesByIds, type BatchIngestSummary } from "./ingestFixturesBatch";
import { addCalendarDays, formatDateInTimeZone } from "./matchday";

type Client = SupabaseClient<Database>;

export type EnrichRecentExpectedXgOptions = {
  supabase: Client;
  client?: SportmonksClient;
  /** Look back this many calendar days from `asOf` (default 2 = today + yesterday). */
  sinceDays?: number;
  /** Anchor date YYYY-MM-DD (default today UTC). */
  asOf?: string;
  leagueIds?: number[];
  seasonIds?: number[];
  /** Cap fixtures re-ingested in one run (default 80). */
  limit?: number;
  chunkSize?: number;
  expectedXgMaxScanPages?: number;
  dryRun?: boolean;
  buildFeatures?: boolean;
};

export type EnrichRecentExpectedXgSummary = {
  sinceDate: string;
  asOf: string;
  finishedScanned: number;
  proxyGapIds: number[];
  ingest: BatchIngestSummary | null;
  notes: string[];
};

function emptyIngest(): BatchIngestSummary {
  return { attempted: 0, ok: 0, flagged: 0, failed: 0, errors: [], results: [] };
}

/**
 * Find finished matches in-window whose team stats are still shot-proxy only,
 * then re-ingest with `/expected/fixtures` attached.
 */
export async function enrichRecentExpectedXg(
  options: EnrichRecentExpectedXgOptions
): Promise<EnrichRecentExpectedXgSummary> {
  const notes: string[] = [];
  const supabase = options.supabase;
  const client = options.client ?? createSportmonksClient({ bulkMode: true });
  const asOf =
    options.asOf ?? formatDateInTimeZone(new Date(), "UTC");
  const sinceDays = Math.max(1, options.sinceDays ?? 2);
  const sinceDate = addCalendarDays(asOf, -(sinceDays - 1));
  const leagueIds = options.leagueIds ?? DEFAULT_GLPM_LEAGUE_IDS;
  const seasonIds = options.seasonIds ?? DEFAULT_GLPM_SEASON_IDS_2026_27;
  const limit = Math.max(1, options.limit ?? 80);
  const chunkSize = Math.max(5, options.chunkSize ?? 25);
  const expectedXgMaxScanPages = options.expectedXgMaxScanPages ?? 120;
  const dryRun = Boolean(options.dryRun);

  const { data: matches, error } = await supabase
    .from("glpm_matches")
    .select("sm_id, league_sm_id, season_id, match_date")
    .gte("match_date", sinceDate)
    .lte("match_date", asOf)
    .in("league_sm_id", leagueIds)
    .in("season_id", seasonIds)
    .not("home_score", "is", null)
    .order("match_date", { ascending: false })
    .limit(Math.max(limit * 4, 200));

  if (error) throw new Error(`enrichRecentExpectedXg matches: ${error.message}`);

  const finishedIds = [
    ...new Set(
      (matches ?? [])
        .map((m) => Number(m.sm_id))
        .filter((id) => Number.isFinite(id) && id > 0)
    ),
  ];

  if (!finishedIds.length) {
    notes.push(
      `SM expected-xG enrich: no finished matches ${sinceDate}..${asOf}`
    );
    return {
      sinceDate,
      asOf,
      finishedScanned: 0,
      proxyGapIds: [],
      ingest: null,
      notes,
    };
  }

  const gapIds: number[] = [];
  for (const slice of chunkIds(finishedIds, 80)) {
    const { data: stats, error: stErr } = await supabase
      .from("glpm_match_team_stats")
      .select("match_sm_id, xg_source, payload")
      .in("match_sm_id", slice);
    if (stErr) throw new Error(`enrichRecentExpectedXg stats: ${stErr.message}`);

    const byMatch = new Map<
      number,
      Array<{ xg_source: string | null; payload: unknown }>
    >();
    for (const row of stats ?? []) {
      const mid = Number(row.match_sm_id);
      if (!Number.isFinite(mid)) continue;
      if (!byMatch.has(mid)) byMatch.set(mid, []);
      byMatch.get(mid)!.push({
        xg_source: (row.xg_source as string | null) ?? null,
        payload: row.payload,
      });
    }

    for (const mid of slice) {
      const rows = byMatch.get(mid) ?? [];
      // Missing stats rows count as gaps (re-ingest will create them).
      const providerRows = rows.filter((r) => isProviderXgRow(r));
      // Both team rows must have real xG; one-sided fill still counts as a gap.
      if (providerRows.length < 2) gapIds.push(mid);
    }
  }

  const proxyGapIds = gapIds.slice(0, limit);
  notes.push(
    `SM expected-xG enrich: scanned=${finishedIds.length} proxy_gaps=${gapIds.length} ingesting=${proxyGapIds.length} window=${sinceDate}..${asOf}`
  );

  if (!proxyGapIds.length) {
    return {
      sinceDate,
      asOf,
      finishedScanned: finishedIds.length,
      proxyGapIds: [],
      ingest: emptyIngest(),
      notes,
    };
  }

  if (dryRun) {
    notes.push(
      `dryRun — would re-ingest fixture ids: ${proxyGapIds.slice(0, 20).join(", ")}${
        proxyGapIds.length > 20 ? "…" : ""
      }`
    );
    return {
      sinceDate,
      asOf,
      finishedScanned: finishedIds.length,
      proxyGapIds,
      ingest: {
        ...emptyIngest(),
        attempted: proxyGapIds.length,
      },
      notes,
    };
  }

  // Process in chunks; attachExpectedXg runs per batch ingest.
  let ingest = emptyIngest();
  for (const chunk of chunkIds(proxyGapIds, chunkSize)) {
    const part = await ingestFixturesByIds(supabase, chunk, {
      client,
      buildFeatures: options.buildFeatures ?? false,
      forceFeatures: false,
      dryRun: false,
      expectedXgMaxScanPages,
    });
    ingest = {
      attempted: ingest.attempted + part.attempted,
      ok: ingest.ok + part.ok,
      flagged: ingest.flagged + part.flagged,
      failed: ingest.failed + part.failed,
      errors: [...ingest.errors, ...part.errors],
      results: [...ingest.results, ...part.results],
    };
  }

  notes.push(
    `SM expected-xG enrich ingest attempted=${ingest.attempted} ok=${ingest.ok} failed=${ingest.failed}`
  );
  if (ingest.errors.length) {
    notes.push(...ingest.errors.slice(0, 8));
  }

  return {
    sinceDate,
    asOf,
    finishedScanned: finishedIds.length,
    proxyGapIds,
    ingest,
    notes,
  };
}
