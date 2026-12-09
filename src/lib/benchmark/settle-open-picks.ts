import {
  benchmarkServiceClient,
  type PlatformBenchmarkPickRow,
} from "@/lib/benchmark/db";
import {
  positionPnl,
  settleValueBoardRow,
} from "@/lib/portfolio/settle-value-board-row";

export type SettlePlatformPicksResult = {
  scanned: number;
  settled: number;
  skipped: number;
  errors: string[];
};

type MatchScoreRow = {
  sm_id: number;
  home_score: number | null;
  away_score: number | null;
  status: string | null;
};

/**
 * Settle open platform benchmark picks against final scores in glpm_matches.
 * Separate from user portfolio settle so bugs cannot cross-update user rows.
 */
export async function settleOpenPlatformPicks(opts?: {
  matchSmIds?: number[];
  limit?: number;
}): Promise<SettlePlatformPicksResult> {
  const client = benchmarkServiceClient();
  if (!client) {
    return { scanned: 0, settled: 0, skipped: 0, errors: ["no service client"] };
  }

  const limit = opts?.limit ?? 500;
  let q = client
    .from("platform_benchmark_picks")
    .select("*")
    .eq("status", "open")
    .limit(limit);

  if (opts?.matchSmIds?.length) {
    q = q.in("match_sm_id", opts.matchSmIds);
  }

  const { data: picks, error } = await q;
  if (error) {
    return { scanned: 0, settled: 0, skipped: 0, errors: [error.message] };
  }

  const rows = (picks ?? []) as PlatformBenchmarkPickRow[];
  if (!rows.length) {
    return { scanned: 0, settled: 0, skipped: 0, errors: [] };
  }

  const matchIds = [...new Set(rows.map((r) => r.match_sm_id))];
  const { data: matches, error: matchError } = await client
    .from("glpm_matches")
    .select("sm_id,home_score,away_score,status")
    .in("sm_id", matchIds);

  if (matchError) {
    return {
      scanned: rows.length,
      settled: 0,
      skipped: 0,
      errors: [matchError.message],
    };
  }

  const byMatch = new Map<number, MatchScoreRow>();
  for (const m of (matches ?? []) as MatchScoreRow[]) {
    byMatch.set(m.sm_id, m);
  }

  let settled = 0;
  let skipped = 0;
  const errors: string[] = [];
  const now = new Date().toISOString();

  for (const row of rows) {
    const match = byMatch.get(row.match_sm_id);
    if (
      !match ||
      match.home_score == null ||
      match.away_score == null ||
      !Number.isFinite(match.home_score) ||
      !Number.isFinite(match.away_score)
    ) {
      skipped += 1;
      continue;
    }

    const status = (match.status ?? "").toLowerCase();
    if (
      status.includes("postpon") ||
      status.includes("cancel") ||
      status.includes("abandon")
    ) {
      const { error: voidErr } = await client
        .from("platform_benchmark_picks")
        .update({
          status: "void",
          home_score: match.home_score,
          away_score: match.away_score,
          hit: null,
          pnl: 0,
          settled_at: now,
          updated_at: now,
        })
        .eq("id", row.id)
        .eq("status", "open");
      if (voidErr) errors.push(voidErr.message);
      else settled += 1;
      continue;
    }

    const result = settleValueBoardRow(
      row.row_id,
      match.home_score,
      match.away_score
    );
    if (!result) {
      skipped += 1;
      continue;
    }

    const pnl = positionPnl(
      result.hit,
      Number(row.stake),
      Number(row.book_odds)
    );
    const { error: updErr } = await client
      .from("platform_benchmark_picks")
      .update({
        status: "settled",
        home_score: match.home_score,
        away_score: match.away_score,
        hit: result.hit,
        pnl,
        settled_at: now,
        updated_at: now,
      })
      .eq("id", row.id)
      .eq("status", "open");

    if (updErr) errors.push(updErr.message);
    else settled += 1;
  }

  return { scanned: rows.length, settled, skipped, errors };
}
