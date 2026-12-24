/**
 * Post-results GLPM refresh: full engine retrain for leagues that played,
 * then force-rescore upcoming fixtures with GLPM-CX (1X2, BTTS, O/U, xG).
 */

import { spawn } from "node:child_process";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../supabase";
import { tryCreateServiceClient } from "../../supabase";
import {
  DEFAULT_GLPM_SEASON_IDS_2026_27,
  SM_LEAGUE,
  SM_SEASON_2026_27,
} from "../../sportmonks/constants";
import {
  resolveTrainSeasonId,
  seasonHasFinishedMatches,
} from "../resolve-train-season";
import { formatDateInTimeZone, resolveMatchdayTimeZone } from "./matchday";
import { loadDailySyncWindow, patchDailySyncWindow } from "./dailySyncWindow";
import { runGlpmUpcomingPredictionSnapshots } from "../run-upcoming-prediction-snapshots";
import { reapplySeasonRatingOverlay } from "../understat-season-overlay";
import { enrichRecentExpectedXg } from "./enrichRecentExpectedXg";
import { createSportmonksClient } from "../../sportmonks/client";

export { resolveTrainSeasonId };

type Client = SupabaseClient<Database>;

const TRAIN_SCRIPTS = [
  "glpm:attack-train",
  "glpm:defence-train",
  "glpm:goalkeeper-train",
  "glpm:build-up-train",
  "glpm:possession-train",
  "glpm:pressing-train",
  "glpm:finishing-train",
] as const;

export type NightRefreshOptions = {
  matchDate?: string;
  timeZone?: string;
  dryRun?: boolean;
  skipTrain?: boolean;
  skipPredict?: boolean;
  supabase?: Client;
  /** Override seasons to train (skips auto-detect). */
  seasonIds?: number[];
  cwd?: string;
};

export type NightRefreshSummary = {
  ok: boolean;
  matchDate: string;
  timeZone: string;
  dryRun: boolean;
  seasonsTrained: number[];
  seasonsSkipped: Array<{ seasonId: number; reason: string }>;
  train: Array<{ seasonId: number; script: string; ok: boolean; detail?: string }>;
  predictions?: Awaited<ReturnType<typeof runGlpmUpcomingPredictionSnapshots>>;
  notes: string[];
};

function runNpm(
  script: string,
  args: string[],
  cwd: string
): Promise<{ status: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn("npm", ["run", script, "--", ...args], {
      cwd,
      env: process.env,
      shell: process.platform === "win32",
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => {
      stdout += String(d);
    });
    child.stderr.on("data", (d) => {
      stderr += String(d);
    });
    child.on("close", (status) => {
      resolve({ status: status ?? 1, stdout, stderr });
    });
  });
}

async function seasonsWithFinishedOnDate(
  client: Client,
  matchDate: string,
  fixtureIds: number[]
): Promise<number[]> {
  if (!fixtureIds.length) return [];
  const { data } = await client
    .from("glpm_matches")
    .select("season_id,home_score,away_score,match_date")
    .in("sm_id", fixtureIds);
  const seasons = new Set<number>();
  for (const row of data ?? []) {
    if (row.season_id == null) continue;
    const finished = row.home_score != null && row.away_score != null;
    const onDay = row.match_date === matchDate;
    if (finished || onDay) seasons.add(row.season_id);
  }
  return [...seasons];
}

/** Fallback when the daily sync window is missing (cron outage) or empty. */
async function seasonsFinishedOnMatchDate(
  client: Client,
  matchDate: string,
  seasonIds: number[]
): Promise<number[]> {
  if (!seasonIds.length) return [];
  const { data, error } = await client
    .from("glpm_matches")
    .select("season_id")
    .eq("match_date", matchDate)
    .not("home_score", "is", null)
    .in("season_id", seasonIds);
  if (error) return [];
  const seasons = new Set<number>();
  for (const row of data ?? []) {
    if (row.season_id != null) seasons.add(row.season_id);
  }
  return [...seasons];
}

export async function runGlpmNightRefresh(
  options: NightRefreshOptions = {}
): Promise<NightRefreshSummary> {
  const notes: string[] = [];
  const timeZone = resolveMatchdayTimeZone(options.timeZone);
  const matchDate =
    options.matchDate ?? formatDateInTimeZone(new Date(), timeZone);
  const dryRun = Boolean(options.dryRun);
  const cwd = options.cwd ?? process.cwd();
  const supabase = options.supabase ?? tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const window = await loadDailySyncWindow(supabase, matchDate);
  if (window?.refresh_done) {
    return {
      ok: true,
      matchDate,
      timeZone,
      dryRun,
      seasonsTrained: [],
      seasonsSkipped: [],
      train: [],
      notes: ["Refresh already done for this matchday"],
    };
  }
  const emptyMatchday = Boolean(window?.empty_matchday);
  if (emptyMatchday) {
    notes.push(
      "Empty matchday — skip 7-engine fit; still overlay + assemble all product seasons from stored xG"
    );
  }

  // Before train: pull SportMonks team xG for recent finished proxy-only rows
  // across all product leagues so Champ / Eerste / Ekstraklasa (and others)
  // permanently store type 5304 once SM publishes after FT.
  try {
    const enrich = await enrichRecentExpectedXg({
      supabase,
      client: createSportmonksClient({ bulkMode: true }),
      asOf: matchDate,
      sinceDays: 2,
      dryRun,
      limit: 300,
      buildFeatures: false,
    });
    notes.push(...enrich.notes);
  } catch (error) {
    notes.push(
      `SM expected-xG enrich failed: ${error instanceof Error ? error.message : String(error)}`
    );
  }

  const preferredByLeague = DEFAULT_GLPM_SEASON_IDS_2026_27;

  let playedSeasonIds =
    options.seasonIds ??
    (window
      ? await seasonsWithFinishedOnDate(supabase, matchDate, window.fixture_ids)
      : []);

  // After a cron outage there may be no daily sync window. Discover finished
  // seasons for this matchday directly from glpm_matches so retrain still runs.
  if (!options.seasonIds && playedSeasonIds.length === 0) {
    const discovered = await seasonsFinishedOnMatchDate(
      supabase,
      matchDate,
      preferredByLeague
    );
    if (discovered.length) {
      playedSeasonIds = discovered;
      notes.push(
        window
          ? `Slate had no finished fixtures — discovered seasons from DB: ${discovered.join(", ")}`
          : `No daily sync window — discovered finished seasons from DB: ${discovered.join(", ")}`
      );
    }
  }

  const playedSet = new Set(playedSeasonIds);
  const candidates = options.seasonIds?.length
    ? options.seasonIds
    : [
        ...playedSeasonIds.filter((id) => preferredByLeague.includes(id)),
        ...preferredByLeague.filter((id) => !playedSet.has(id)),
      ];
  const skipEngines =
    emptyMatchday && !options.seasonIds && playedSeasonIds.length === 0;

  const seasonsTrained: number[] = [];
  const seasonsSkipped: Array<{ seasonId: number; reason: string }> = [];
  const trainLog: NightRefreshSummary["train"] = [];

  if (options.skipTrain) {
    notes.push("skipTrain=true");
  } else {
    notes.push(
      skipEngines
        ? "Overlay-only for all product seasons (no finished matchday fixtures)"
        : "Full 7-engine train on every product season with finished matches (entire season tables, not a subsample)"
    );
    const leagueBySeason = new Map<number, number>([
      [SM_SEASON_2026_27.PREMIER_LEAGUE, SM_LEAGUE.PREMIER_LEAGUE],
      [SM_SEASON_2026_27.EREDIVISIE, SM_LEAGUE.EREDIVISIE],
      [SM_SEASON_2026_27.CHAMPIONSHIP, SM_LEAGUE.CHAMPIONSHIP],
      [SM_SEASON_2026_27.SERIE_A, SM_LEAGUE.SERIE_A],
      [SM_SEASON_2026_27.BUNDESLIGA, SM_LEAGUE.BUNDESLIGA],
      [SM_SEASON_2026_27.LA_LIGA, SM_LEAGUE.LA_LIGA],
      [SM_SEASON_2026_27.EERSTE_DIVISIE, SM_LEAGUE.EERSTE_DIVISIE],
      [SM_SEASON_2026_27.EKSTRAKLASA, SM_LEAGUE.EKSTRAKLASA],
    ]);

    const resolved = new Set<number>();
    for (const preferred of candidates) {
      const leagueId = leagueBySeason.get(preferred);
      const pick = await resolveTrainSeasonId(supabase, preferred, leagueId);
      if (!(await seasonHasFinishedMatches(supabase, pick.seasonId))) {
        seasonsSkipped.push({
          seasonId: preferred,
          reason: "no_finished_matches_for_train",
        });
        continue;
      }
      resolved.add(pick.seasonId);
      notes.push(`Train season ${pick.seasonId} (${pick.reason}) for preferred ${preferred}`);
    }

    for (const seasonId of resolved) {
      if (dryRun) {
        seasonsTrained.push(seasonId);
        trainLog.push({
          seasonId,
          script: "(dry-run)",
          ok: true,
          detail: "would train 7 engines + assemble + bayesian",
        });
        continue;
      }

      let seasonOk = true;
      if (!skipEngines) {
        const gkStats = await runNpm(
          "glpm:sm-backfill-gk",
          [String(seasonId)],
          cwd
        );
        trainLog.push({
          seasonId,
          script: "glpm:sm-backfill-gk",
          ok: gkStats.status === 0,
          detail:
            gkStats.status === 0
              ? undefined
              : (gkStats.stderr || gkStats.stdout).slice(-500),
        });
        if (gkStats.status !== 0) {
          notes.push(`FAILED glpm:sm-backfill-gk season ${seasonId}`);
          continue;
        }
        for (const script of TRAIN_SCRIPTS) {
          const out = await runNpm(script, ["--season-id", String(seasonId)], cwd);
          const ok = out.status === 0;
          trainLog.push({
            seasonId,
            script,
            ok,
            detail: ok ? undefined : (out.stderr || out.stdout).slice(-500),
          });
          if (!ok) {
            seasonOk = false;
            notes.push(`FAILED ${script} season ${seasonId}`);
            break;
          }
        }
        if (!seasonOk) continue;
      } else {
        trainLog.push({
          seasonId,
          script: "(engines)",
          ok: true,
          detail: "skipped engines (empty matchday overlay-only)",
        });
      }

      const assemble = await runNpm(
        "glpm:assemble-vectors",
        ["--season-id", String(seasonId)],
        cwd
      );
      trainLog.push({
        seasonId,
        script: "glpm:assemble-vectors",
        ok: assemble.status === 0,
        detail:
          assemble.status === 0
            ? undefined
            : (assemble.stderr || assemble.stdout).slice(-500),
      });
      if (assemble.status !== 0) {
        notes.push(`FAILED assemble-vectors season ${seasonId}`);
        continue;
      }

      if (!skipEngines) {
        const bayes = await runNpm(
          "glpm:bayesian-update",
          ["--season-id", String(seasonId), "--half-life", "90"],
          cwd
        );
        trainLog.push({
          seasonId,
          script: "glpm:bayesian-update",
          ok: bayes.status === 0,
          detail:
            bayes.status === 0
              ? "ok"
              : `warning: ${(bayes.stderr || bayes.stdout).slice(-300)}`,
        });
        // Bayesian failure is non-fatal (same as league-run).
      }

      // Rebuild A/D/FR from all stored provider-grade xG (SM, xGscore, FootyStats, …).
      const overlay = await reapplySeasonRatingOverlay(seasonId, cwd);
      if (overlay.attempted) {
        trainLog.push({
          seasonId,
          script: "glpm:season-rating-overlay",
          ok: overlay.ok,
          detail: overlay.detail,
        });
        if (!overlay.ok) {
          notes.push(`FAILED season rating overlay for ${seasonId}`);
        } else {
          notes.push(`Re-applied season A/D/FR overlay for season ${seasonId}`);
        }
      }

      const gkRefresh = await runNpm(
        "glpm:refresh-team-gk",
        ["--season-id", String(seasonId)],
        cwd
      );
      trainLog.push({
        seasonId,
        script: "glpm:refresh-team-gk",
        ok: gkRefresh.status === 0,
        detail:
          gkRefresh.status === 0
            ? undefined
            : (gkRefresh.stderr || gkRefresh.stdout).slice(-500),
      });

      seasonsTrained.push(seasonId);
    }
  }

  // Style-vs-style Layer-2 backfill (GLPM-CX insights). Non-fatal.
  const vsStyleSeasonIds = [
    ...new Set([
      ...seasonsTrained,
      ...(playedSeasonIds.length ? playedSeasonIds : []),
    ]),
  ];
  if (!vsStyleSeasonIds.length) {
    notes.push("skip vs-style backfill (no seasons to process)");
  } else if (dryRun) {
    notes.push(
      `dryRun — would backfill vs-style for seasons: ${vsStyleSeasonIds.join(", ")}`
    );
  } else {
    for (const seasonId of vsStyleSeasonIds) {
      const vs = await runNpm(
        "glpm:backfill-vs-style",
        ["--season-id", String(seasonId)],
        cwd
      );
      trainLog.push({
        seasonId,
        script: "glpm:backfill-vs-style",
        ok: vs.status === 0,
        detail:
          vs.status === 0
            ? (vs.stdout || "").trim().slice(-200) || "ok"
            : (vs.stderr || vs.stdout).slice(-400),
      });
      if (vs.status !== 0) {
        notes.push(
          `WARNING glpm:backfill-vs-style season ${seasonId} failed (non-fatal)`
        );
      } else {
        notes.push(`vs-style backfill ok season ${seasonId}`);
      }
    }
  }

  let predictions: NightRefreshSummary["predictions"];
  if (!options.skipPredict) {
    if (dryRun) {
      notes.push("dryRun — skip upcoming predictions");
    } else {
      predictions = await runGlpmUpcomingPredictionSnapshots({
        client: supabase,
        force: true,
        maxPerCompetition: 96,
      });
      notes.push(
        `Upcoming predictions written=${predictions.predictionsWritten} attempted=${predictions.fixturesAttempted}`
      );
    }
  } else {
    notes.push("skipPredict=true");
  }

  // Value Opportunities: score finished locks → rebuild per-league confidence layers.
  // Also settle open user portfolio positions and platform benchmark picks.
  if (!dryRun) {
    try {
      const { settleOpenPortfolioPositions, anonymizeExpiredArchivedPositions } =
        await import("@/lib/portfolio/settle-open-positions");
      const settle = await settleOpenPortfolioPositions();
      const anonymize = await anonymizeExpiredArchivedPositions(30);
      notes.push(
        `portfolio settle scanned=${settle.settled}/${settle.scanned} anonymized=${anonymize.anonymized}`
      );
    } catch (err) {
      notes.push(
        `WARNING portfolio settle failed (non-fatal): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }

    try {
      const { loadTopValuePicksCached, revalidateValueTopPicksCaches } =
        await import("@/lib/benchmark/top-value-picks");
      const { invalidateValueBoardProcessCache } = await import(
        "@/lib/value-opportunities/board-load-cached"
      );
      invalidateValueBoardProcessCache();

      const { syncPlatformBenchmarkPicks } = await import(
        "@/lib/benchmark/sync-qualifying-picks"
      );
      const { syncOpenPlatformPicksFromOddsHistory } = await import(
        "@/lib/benchmark/sync-open-from-odds-history"
      );
      const { backfillSettledPlatformBenchmarkPicks } = await import(
        "@/lib/benchmark/backfill-settled-picks"
      );
      const { settleOpenPlatformPicks } = await import(
        "@/lib/benchmark/settle-open-picks"
      );
      const sync = await syncPlatformBenchmarkPicks();
      const hist = await syncOpenPlatformPicksFromOddsHistory();
      const backfill = await backfillSettledPlatformBenchmarkPicks({
        lookbackDays: 14,
      });
      const platform = await settleOpenPlatformPicks();
      revalidateValueTopPicksCaches({ clearProcess: false });
      await loadTopValuePicksCached(5);
      notes.push(
        `platform benchmark sync inserted=${sync.inserted} hist inserted=${hist.inserted} backfill upserted=${backfill.upserted} settle=${platform.settled}/${platform.scanned}`
      );
    } catch (err) {
      notes.push(
        `WARNING platform benchmark settle failed (non-fatal): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }

    const evalRun = await runNpm("glpm:evaluate-markets", [], cwd);
    trainLog.push({
      seasonId: 0,
      script: "glpm:evaluate-markets",
      ok: evalRun.status === 0,
      detail:
        evalRun.status === 0
          ? (evalRun.stdout || "").trim().slice(-240) || "ok"
          : (evalRun.stderr || evalRun.stdout).slice(-400),
    });
    if (evalRun.status !== 0) {
      notes.push("WARNING glpm:evaluate-markets failed (non-fatal)");
    } else {
      notes.push("market evaluations refreshed");
      const confRun = await runNpm("glpm:calibrate-confidence", [], cwd);
      trainLog.push({
        seasonId: 0,
        script: "glpm:calibrate-confidence",
        ok: confRun.status === 0,
        detail:
          confRun.status === 0
            ? (confRun.stdout || "").trim().slice(-240) || "ok"
            : (confRun.stderr || confRun.stdout).slice(-400),
      });
      if (confRun.status !== 0) {
        notes.push("WARNING glpm:calibrate-confidence failed (non-fatal)");
      } else {
        notes.push("per-league confidence layers rebuilt");

        const baselineRun = await runNpm("glpm:reliability-baseline", [], cwd);
        trainLog.push({
          seasonId: 0,
          script: "glpm:reliability-baseline",
          ok: baselineRun.status === 0,
          detail:
            baselineRun.status === 0
              ? (baselineRun.stdout || "").trim().slice(-240) || "ok"
              : (baselineRun.stderr || baselineRun.stdout).slice(-400),
        });
        if (baselineRun.status !== 0) {
          notes.push("WARNING glpm:reliability-baseline failed (non-fatal)");
        } else {
          notes.push("reliability baseline refreshed");
        }

        const marketCalRun = await runNpm(
          "glpm:calibrate-market-models",
          [],
          cwd
        );
        trainLog.push({
          seasonId: 0,
          script: "glpm:calibrate-market-models",
          ok: marketCalRun.status === 0,
          detail:
            marketCalRun.status === 0
              ? (marketCalRun.stdout || "").trim().slice(-240) || "ok"
              : (marketCalRun.stderr || marketCalRun.stdout).slice(-400),
        });
        if (marketCalRun.status !== 0) {
          notes.push("WARNING glpm:calibrate-market-models failed (non-fatal)");
        } else {
          notes.push("per-league market models recalibrated");
        }

        // Weekly score-grid + sharp-shrink (UTC Monday = day 1).
        const utcDay = new Date().getUTCDay();
        if (utcDay === 1) {
          for (const competitionId of [
            SM_LEAGUE.PREMIER_LEAGUE,
            SM_LEAGUE.CHAMPIONSHIP,
            SM_LEAGUE.EREDIVISIE,
            SM_LEAGUE.BUNDESLIGA,
            SM_LEAGUE.SERIE_A,
            SM_LEAGUE.LA_LIGA,
            SM_LEAGUE.EERSTE_DIVISIE,
            SM_LEAGUE.EKSTRAKLASA,
          ]) {
            const sg = await runNpm(
              "glpm:calibrate-score-grid",
              ["--competition-id", String(competitionId)],
              cwd
            );
            trainLog.push({
              seasonId: competitionId,
              script: "glpm:calibrate-score-grid",
              ok: sg.status === 0,
              detail:
                sg.status === 0
                  ? (sg.stdout || "").trim().slice(-200) || "ok"
                  : (sg.stderr || sg.stdout).slice(-400),
            });
            if (sg.status !== 0) {
              notes.push(
                `WARNING glpm:calibrate-score-grid competition ${competitionId} failed (non-fatal)`
              );
            }
          }
          const shrink = await runNpm("glpm:calibrate-sharp-shrink", [], cwd);
          trainLog.push({
            seasonId: 0,
            script: "glpm:calibrate-sharp-shrink",
            ok: shrink.status === 0,
            detail:
              shrink.status === 0
                ? (shrink.stdout || "").trim().slice(-200) || "ok"
                : (shrink.stderr || shrink.stdout).slice(-400),
          });
          if (shrink.status !== 0) {
            notes.push("WARNING glpm:calibrate-sharp-shrink failed (non-fatal)");
          } else {
            notes.push("weekly sharp-shrink / score-grid block finished");
          }
        }
      }
    }
  } else {
    notes.push("dryRun — skip market evaluate / confidence calibrate");
  }

  const trainFailed = trainLog.some(
    (t) =>
      !t.ok &&
      t.script !== "glpm:bayesian-update" &&
      t.script !== "glpm:backfill-vs-style" &&
      t.script !== "glpm:evaluate-markets" &&
      t.script !== "glpm:calibrate-confidence" &&
      t.script !== "glpm:reliability-baseline" &&
      t.script !== "glpm:calibrate-market-models" &&
      t.script !== "glpm:calibrate-score-grid" &&
      t.script !== "glpm:calibrate-sharp-shrink"
  );
  const predictFailed = predictions ? !predictions.ok : false;
  const ok = !trainFailed && !predictFailed;

  if (!dryRun && ok) {
    const patched = await patchDailySyncWindow(supabase, matchDate, {
      refresh_done: true,
      refresh_summary: {
        seasonsTrained,
        seasonsSkipped,
        train: trainLog,
        predictions,
      },
    });
    if (!patched) {
      notes.push(
        `No daily sync window for ${matchDate} — refresh completed without marking refresh_done`
      );
    }
  } else if (!dryRun && !ok) {
    const patched = await patchDailySyncWindow(supabase, matchDate, {
      refresh_summary: {
        ok: false,
        seasonsTrained,
        seasonsSkipped,
        train: trainLog,
        predictions,
      },
    });
    if (!patched) {
      notes.push(
        `No daily sync window for ${matchDate} — could not persist refresh_summary`
      );
    } else {
      notes.push("Refresh NOT marked done — dispatcher will retry");
    }
  }

  return {
    ok,
    matchDate,
    timeZone,
    dryRun,
    seasonsTrained,
    seasonsSkipped,
    train: trainLog,
    predictions,
    notes,
  };
}

/** Resolve repo root when invoked from nested cwd. */
export function nightRefreshRepoRoot(): string {
  return path.resolve(process.cwd());
}
