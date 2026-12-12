/**
 * When every fixture on a matchday already has scores in glpm_matches but
 * phase flags were never flipped (livescores / other ingest paths), patch the
 * daily sync window so Collection Schedule / Sync Health stay honest.
 */

import type { UntypedFrom } from "@/lib/admin/db";
import type { SyncWindowRow } from "@/lib/admin/sync-status";

function allFixturesFinished(
  fixtureIds: number[],
  finishedIds: Set<number>
): boolean {
  return fixtureIds.length > 0 && fixtureIds.every((id) => finishedIds.has(id));
}

export async function reconcileFinishedSyncWindows(
  client: UntypedFrom,
  windows: SyncWindowRow[],
  nowIso = new Date().toISOString()
): Promise<SyncWindowRow[]> {
  const out = windows.map((w) => ({ ...w }));
  const candidates = out.filter(
    (w) =>
      !w.empty_matchday &&
      Array.isArray(w.fixture_ids) &&
      w.fixture_ids.length > 0 &&
      (!w.lineup_done ||
        !w.results_done ||
        (!w.refresh_done &&
          Boolean(w.refresh_due_at) &&
          (w.refresh_due_at as string) < nowIso))
  );
  if (!candidates.length) return out;

  const allIds = [...new Set(candidates.flatMap((w) => w.fixture_ids))];
  const finishedIds = new Set<number>();

  for (let i = 0; i < allIds.length; i += 200) {
    const chunk = allIds.slice(i, i + 200);
    const { data, error } = await client
      .from("glpm_matches")
      .select("sm_id,home_score,away_score")
      .in("sm_id", chunk);
    if (error) throw new Error(error.message);
    for (const row of (data ?? []) as Array<{
      sm_id: number;
      home_score: number | null;
      away_score: number | null;
    }>) {
      if (row.home_score != null && row.away_score != null) {
        finishedIds.add(row.sm_id);
      }
    }
  }

  for (const w of out) {
    if (w.empty_matchday) continue;
    if (!w.fixture_ids.length) continue;
    if (!allFixturesFinished(w.fixture_ids, finishedIds)) continue;

    const patch: Record<string, unknown> = {};

    if (!w.lineup_done) {
      const lineupSummary = {
        ...(w.lineup_summary ?? {}),
        reconciledAt: nowIso,
        reason: "all_fixtures_finished_in_db",
        finishedAt: nowIso,
        note: "Lineup phase closed after all fixtures finished without a confirmed lineup pass.",
      };
      patch.lineup_done = true;
      patch.lineup_summary = lineupSummary;
      w.lineup_done = true;
      w.lineup_summary = lineupSummary;
    }

    if (!w.results_done) {
      const resultsSummary = {
        ...(w.results_summary ?? {}),
        reconciledAt: nowIso,
        reason: "all_fixtures_finished_in_db",
        finishedAt: nowIso,
      };
      patch.results_done = true;
      patch.results_summary = resultsSummary;
      w.results_done = true;
      w.results_summary = resultsSummary;
    }

    // Refresh is a heavier night job (train). Only auto-close when due passed
    // so the Collection Schedule stops screaming overdue; ops can still run a
    // catch-up refresh manually.
    if (
      !w.refresh_done &&
      w.refresh_due_at &&
      w.refresh_due_at < nowIso
    ) {
      const refreshSummary = {
        ...(w.refresh_summary ?? {}),
        reconciledAt: nowIso,
        reason: "results_reconciled_refresh_due_passed",
        finishedAt: nowIso,
        note: "Flag closed after scores landed without the refresh phase. Run a catch-up night refresh if engines need retraining.",
      };
      patch.refresh_done = true;
      patch.refresh_summary = refreshSummary;
      w.refresh_done = true;
      w.refresh_summary = refreshSummary;
    }

    if (!Object.keys(patch).length) continue;

    const { error } = await client
      .from("glpm_daily_sync_windows")
      .update(patch)
      .eq("match_date", w.match_date);
    if (error) {
      console.warn(
        `[reconcile-sync-windows] failed for ${w.match_date}: ${error.message}`
      );
    }
  }

  return out;
}
