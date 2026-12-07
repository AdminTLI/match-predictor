import { portfolioServiceClient, type PortfolioPositionRow } from "@/lib/portfolio/db";
import {
  positionPnl,
  settleValueBoardRow,
} from "@/lib/portfolio/settle-value-board-row";

export type SettleOpenResult = {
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
 * Settle open portfolio positions for matches with final scores in glpm_matches.
 */
export async function settleOpenPortfolioPositions(opts?: {
  matchSmIds?: number[];
  limit?: number;
}): Promise<SettleOpenResult> {
  const client = portfolioServiceClient();
  if (!client) {
    return { scanned: 0, settled: 0, skipped: 0, errors: ["no service client"] };
  }

  const limit = opts?.limit ?? 500;
  let q = client
    .from("user_portfolio_positions")
    .select("*")
    .eq("status", "open")
    .is("anonymized_at", null)
    .limit(limit);

  if (opts?.matchSmIds?.length) {
    q = q.in("match_sm_id", opts.matchSmIds);
  }

  const { data: positions, error } = await q;
  if (error) {
    return { scanned: 0, settled: 0, skipped: 0, errors: [error.message] };
  }

  const rows = (positions ?? []) as PortfolioPositionRow[];
  if (!rows.length) {
    return { scanned: 0, settled: 0, skipped: 0, errors: [] };
  }

  const matchIds = [...new Set(rows.map((r) => r.match_sm_id))];
  const { data: matches, error: matchError } = await client
    .from("glpm_matches")
    .select("sm_id,home_score,away_score,status")
    .in("sm_id", matchIds);

  if (matchError) {
    return { scanned: rows.length, settled: 0, skipped: 0, errors: [matchError.message] };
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
        .from("user_portfolio_positions")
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

    const result = settleValueBoardRow(row.row_id, match.home_score, match.away_score);
    if (!result) {
      skipped += 1;
      continue;
    }

    const pnl = positionPnl(result.hit, Number(row.stake), Number(row.book_odds));
    const { error: updErr } = await client
      .from("user_portfolio_positions")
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

/** Anonymize archived positions older than retentionDays. */
export async function anonymizeExpiredArchivedPositions(
  retentionDays = 30
): Promise<{ anonymized: number; errors: string[] }> {
  const client = portfolioServiceClient();
  if (!client) return { anonymized: 0, errors: ["no service client"] };

  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
  const now = new Date().toISOString();

  const { data, error } = await client
    .from("user_portfolio_positions")
    .update({
      user_id: null,
      home_team_name: null,
      away_team_name: null,
      anonymized_at: now,
      updated_at: now,
    })
    .eq("status", "archived")
    .is("anonymized_at", null)
    .lt("archived_at", cutoff)
    .select("id");

  if (error) return { anonymized: 0, errors: [error.message] };
  return { anonymized: (data ?? []).length, errors: [] };
}
