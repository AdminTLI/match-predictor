import { readFileSync } from "fs";
import path from "path";
import {
  buildReliabilityBaseline,
  type ReliabilityBaselineReport,
  type ReliabilityEvalRow,
} from "@/lib/glpm/reliability-baseline";
import { adminServiceClient } from "@/lib/admin/db";
import { GLPM_LEAGUE_META } from "@/lib/glpm/live-scores/league-meta";

export type CalibrationGapRow = {
  leagueSmId: number;
  leagueName: string;
  marketId: string;
  marketKey: string;
  n: number;
  hitRate: number;
  avgPred: number;
  calibrationGap: number;
};

export type CalibrationGapsPayload = {
  generatedAt: string;
  source: "live" | "baseline_json";
  rows: CalibrationGapRow[];
};

function leagueName(id: number): string {
  return GLPM_LEAGUE_META[id]?.name ?? `League ${id}`;
}

function flattenReport(
  report: ReliabilityBaselineReport
): CalibrationGapRow[] {
  const rows: CalibrationGapRow[] = [];
  for (const league of report.leagues) {
    for (const market of league.markets) {
      rows.push({
        leagueSmId: league.leagueSmId,
        leagueName: leagueName(league.leagueSmId),
        marketId: market.marketId,
        marketKey: market.marketKey,
        n: market.n,
        hitRate: market.hitRate,
        avgPred: market.avgPred,
        calibrationGap: market.calibrationGap,
      });
    }
  }
  return rows.sort((a, b) =>
    a.leagueName === b.leagueName
      ? Math.abs(b.calibrationGap) - Math.abs(a.calibrationGap)
      : a.leagueName.localeCompare(b.leagueName)
  );
}

function loadBaselineJson(): ReliabilityBaselineReport | null {
  try {
    const filePath = path.join(
      process.cwd(),
      "data/glpm/calibration/baselines/latest.json"
    );
    const raw = JSON.parse(readFileSync(filePath, "utf8")) as ReliabilityBaselineReport;
    if (!raw?.leagues) return null;
    return raw;
  } catch {
    return null;
  }
}

export async function loadCalibrationGaps(): Promise<CalibrationGapsPayload> {
  const client = adminServiceClient();
  if (client) {
    const { data, error } = await client
      .from("glpm_market_evaluations")
      .select(
        "league_sm_id,market_id,market_key,predicted,actual,loss_value,match_date,match_sm_id"
      )
      .limit(20000);

    if (!error && data && data.length > 0) {
      const report = buildReliabilityBaseline(data as ReliabilityEvalRow[]);
      return {
        generatedAt: report.computedAt,
        source: "live",
        rows: flattenReport(report),
      };
    }
  }

  const fallback = loadBaselineJson();
  if (fallback) {
    return {
      generatedAt: fallback.computedAt ?? new Date().toISOString(),
      source: "baseline_json",
      rows: flattenReport(fallback),
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    source: "baseline_json",
    rows: [],
  };
}
