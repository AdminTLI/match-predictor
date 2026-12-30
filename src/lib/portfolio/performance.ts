import { buildBenchmarkAggregate, type BenchmarkAggregate } from "@/lib/benchmark/aggregate";
import {
  buildCumulativeRoiSeries,
  type CumulativeRoiPoint,
} from "@/lib/benchmark/series";
import {
  loadTopValuePicksCached,
  type PlatformTopValuePick,
} from "@/lib/benchmark/top-value-picks";
import {
  benchmarkWindowRange,
  settledAtInWindow,
  type BenchmarkWindow,
} from "@/lib/benchmark/windows";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import {
  portfolioServiceClient,
  type PortfolioPositionRow,
} from "@/lib/portfolio/db";

export type PortfolioPerformance = {
  window: BenchmarkWindow;
  from: string;
  to: string;
  you: BenchmarkAggregate;
  series: CumulativeRoiPoint[];
  topValuePicks: PlatformTopValuePick[];
  valueUnlocked: boolean;
};

/**
 * Owner-scoped betting performance for a window. Platform results are admin
 * only and must never be added to this user-facing payload.
 */
export async function loadPortfolioPerformance(input: {
  userId: string;
  window: BenchmarkWindow;
  now?: Date;
  role?: string | null;
  /** Set false where the picks are not shown; building them can be slow. */
  includeValuePicks?: boolean;
}): Promise<PortfolioPerformance> {
  const range = benchmarkWindowRange(input.window, input.now ?? new Date());
  const portfolioClient = portfolioServiceClient();
  if (!portfolioClient) {
    throw new Error("Database is not configured.");
  }

  const includeValuePicks = input.includeValuePicks ?? true;
  const [portfolioRes, topValuePicks, entitlements] = await Promise.all([
    portfolioClient
      .from("user_portfolio_positions")
      .select("status,hit,pnl,stake,book_odds,settled_at")
      .eq("user_id", input.userId)
      .is("anonymized_at", null)
      .in("status", ["open", "settled", "void"]),
    includeValuePicks ? loadTopValuePicksCached(5) : [],
    includeValuePicks
      ? getUserEntitlements(input.userId, { role: input.role ?? "user" })
      : null,
  ]);

  if (portfolioRes.error) throw new Error(portfolioRes.error.message);

  const portfolioRows = (portfolioRes.data ?? []) as Pick<
    PortfolioPositionRow,
    "status" | "hit" | "pnl" | "stake" | "book_odds" | "settled_at"
  >[];

  const youSettled = portfolioRows.filter(
    (r) =>
      r.status === "settled" &&
      settledAtInWindow(r.settled_at, range.fromIso, range.toIso)
  );
  const youOpen = portfolioRows.filter((r) => r.status === "open");
  const valueUnlocked = Boolean(entitlements?.features.allowHomeOraclePicks);

  return {
    window: input.window,
    from: range.fromIso,
    to: range.toIso,
    you: buildBenchmarkAggregate(youSettled, youOpen.length, [
      ...youSettled,
      ...youOpen,
    ]),
    series: buildCumulativeRoiSeries(youSettled),
    topValuePicks: valueUnlocked ? topValuePicks : [],
    valueUnlocked,
  };
}
