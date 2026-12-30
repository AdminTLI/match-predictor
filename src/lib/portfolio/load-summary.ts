import {
  benchmarkWindowRange,
  type BenchmarkWindow,
} from "@/lib/benchmark/windows";
import { portfolioServiceClient, type PortfolioPositionRow } from "@/lib/portfolio/db";
import { mapPosition } from "@/lib/portfolio/mappers";
import {
  buildPortfolioSummary,
  filterPortfolioRowsForSettledWindow,
} from "@/lib/portfolio/summary";

/**
 * Owner-scoped positions and totals. `userId` must come from the session,
 * never from client input.
 */
export async function loadPortfolioSummary(
  userId: string,
  window: BenchmarkWindow | null = null
) {
  const client = portfolioServiceClient();
  if (!client) throw new Error("Database is not configured.");

  const { data, error } = await client
    .from("user_portfolio_positions")
    .select("*")
    .eq("user_id", userId)
    .is("anonymized_at", null)
    .in("status", ["open", "settled", "void", "archived"])
    .order("kickoff_at", { ascending: false, nullsFirst: false });
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as PortfolioPositionRow[];
  const range = window ? benchmarkWindowRange(window) : null;
  const summaryRows = range
    ? filterPortfolioRowsForSettledWindow(rows, {
        settledFromIso: range.fromIso,
        settledToIso: range.toIso,
      })
    : rows;

  return {
    window,
    from: range?.fromIso ?? null,
    to: range?.toIso ?? null,
    summary: buildPortfolioSummary(summaryRows),
    positions: rows.map(mapPosition),
  };
}

export type PortfolioSummaryPayload = Awaited<ReturnType<typeof loadPortfolioSummary>>;
