import { SPORTMONKS_CRON_LEGEND } from "@/lib/admin/cron-legend";
import { adminServiceClient } from "@/lib/admin/db";
import { reconcileFinishedSyncWindows } from "@/lib/admin/reconcile-sync-windows";

export type SyncWindowRow = {
  match_date: string;
  time_zone: string;
  fixture_ids: number[];
  first_kickoff_at: string | null;
  last_kickoff_at: string | null;
  lineup_due_at: string | null;
  results_due_at: string | null;
  refresh_due_at: string | null;
  empty_matchday: boolean;
  lineup_done: boolean;
  results_done: boolean;
  refresh_done: boolean;
  lineup_confirmed_count: number;
  morning_summary: Record<string, unknown> | null;
  lineup_summary: Record<string, unknown> | null;
  results_summary: Record<string, unknown> | null;
  refresh_summary: Record<string, unknown> | null;
  updated_at: string;
};

export type SyncHealthPhase = {
  phase: "morning" | "lineup" | "results" | "refresh";
  lastSuccessAt: string | null;
  lastMatchDate: string | null;
};

export type SyncStatusPayload = {
  generatedAt: string;
  cronLegend: typeof SPORTMONKS_CRON_LEGEND;
  windows: SyncWindowRow[];
  health: {
    phases: SyncHealthPhase[];
    failedFixtureHints: number;
    staleWindows: Array<{
      match_date: string;
      phase: string;
      dueAt: string;
    }>;
  };
};

function summaryFailedCount(summary: Record<string, unknown> | null): number {
  if (!summary) return 0;
  const keys = ["failed", "failures", "errorCount", "failedFixtures"];
  for (const key of keys) {
    const n = Number(summary[key]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  const ingest = summary.ingest as Record<string, unknown> | undefined;
  if (ingest) {
    const n = Number(ingest.failed ?? ingest.failures);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

function phaseDoneAt(
  windows: SyncWindowRow[],
  predicate: (w: SyncWindowRow) => boolean,
  summaryKey: keyof SyncWindowRow
): SyncHealthPhase {
  // Lineup / results / refresh are auto-marked done on empty matchdays with no
  // real phase work, so those phases ignore blank days. Morning still fetches
  // the slate, refreshes kickoffs, and writes morning_summary, including on
  // empty days. Counting those runs keeps Morning from looking stale across a
  // fixture-free stretch.
  const done = windows
    .filter((w) =>
      summaryKey === "morning_summary"
        ? predicate(w)
        : !w.empty_matchday && predicate(w)
    )
    .map((w) => {
      const summary = w[summaryKey] as Record<string, unknown> | null;
      const finishedAt =
        (summary &&
          typeof summary.finishedAt === "string" &&
          summary.finishedAt) ||
        (summary &&
          typeof summary.completedAt === "string" &&
          summary.completedAt) ||
        (summary &&
          typeof summary.reconciledAt === "string" &&
          summary.reconciledAt) ||
        w.updated_at ||
        null;
      return { w, finishedAt };
    })
    .sort((a, b) => {
      const aAt = a.finishedAt ?? "";
      const bAt = b.finishedAt ?? "";
      if (aAt !== bAt) return bAt.localeCompare(aAt);
      return b.w.match_date.localeCompare(a.w.match_date);
    });
  const latest = done[0]?.w ?? null;
  const finishedAt = done[0]?.finishedAt ?? null;

  const phase =
    summaryKey === "morning_summary"
      ? "morning"
      : summaryKey === "lineup_summary"
        ? "lineup"
        : summaryKey === "results_summary"
          ? "results"
          : "refresh";

  return {
    phase,
    lastSuccessAt: finishedAt,
    lastMatchDate: latest?.match_date ?? null,
  };
}

export async function loadAdminSyncStatus(options?: {
  lookbackDays?: number;
  aheadDays?: number;
}): Promise<SyncStatusPayload> {
  const lookbackDays = options?.lookbackDays ?? 14;
  const aheadDays = options?.aheadDays ?? 7;
  const client = adminServiceClient();
  if (!client) {
    throw new Error("Database is not configured.");
  }

  const now = new Date();
  const from = new Date(now);
  from.setUTCDate(from.getUTCDate() - lookbackDays);
  const to = new Date(now);
  to.setUTCDate(to.getUTCDate() + aheadDays);

  const fromDate = from.toISOString().slice(0, 10);
  const toDate = to.toISOString().slice(0, 10);

  const { data, error } = await client
    .from("glpm_daily_sync_windows")
    .select(
      "match_date,time_zone,fixture_ids,first_kickoff_at,last_kickoff_at,lineup_due_at,results_due_at,refresh_due_at,empty_matchday,lineup_done,results_done,refresh_done,lineup_confirmed_count,morning_summary,lineup_summary,results_summary,refresh_summary,updated_at"
    )
    .gte("match_date", fromDate)
    .lte("match_date", toDate)
    .order("match_date", { ascending: false });

  if (error) throw new Error(error.message);

  const nowIso = now.toISOString();
  const windows = await reconcileFinishedSyncWindows(
    client,
    (data ?? []) as SyncWindowRow[],
    nowIso
  );

  let failedFixtureHints = 0;
  for (const w of windows) {
    failedFixtureHints += summaryFailedCount(w.morning_summary);
    failedFixtureHints += summaryFailedCount(w.lineup_summary);
    failedFixtureHints += summaryFailedCount(w.results_summary);
    failedFixtureHints += summaryFailedCount(w.refresh_summary);
  }

  const staleWindows: SyncStatusPayload["health"]["staleWindows"] = [];
  for (const w of windows) {
    if (w.empty_matchday) continue;
    if (w.lineup_due_at && w.lineup_due_at < nowIso && !w.lineup_done) {
      staleWindows.push({
        match_date: w.match_date,
        phase: "lineup",
        dueAt: w.lineup_due_at,
      });
    }
    if (w.results_due_at && w.results_due_at < nowIso && !w.results_done) {
      staleWindows.push({
        match_date: w.match_date,
        phase: "results",
        dueAt: w.results_due_at,
      });
    }
    if (
      w.refresh_due_at &&
      w.refresh_due_at < nowIso &&
      w.results_done &&
      !w.refresh_done
    ) {
      staleWindows.push({
        match_date: w.match_date,
        phase: "refresh",
        dueAt: w.refresh_due_at,
      });
    }
  }

  return {
    generatedAt: nowIso,
    cronLegend: SPORTMONKS_CRON_LEGEND,
    windows,
    health: {
      phases: [
        phaseDoneAt(
          windows,
          (w) => Boolean(w.morning_summary) || w.fixture_ids?.length > 0,
          "morning_summary"
        ),
        phaseDoneAt(windows, (w) => w.lineup_done, "lineup_summary"),
        phaseDoneAt(windows, (w) => w.results_done, "results_summary"),
        phaseDoneAt(windows, (w) => w.refresh_done, "refresh_summary"),
      ],
      failedFixtureHints,
      staleWindows,
    },
  };
}
