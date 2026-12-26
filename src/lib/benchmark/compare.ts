import { buildBenchmarkAggregate, type BenchmarkAggregate } from "@/lib/benchmark/aggregate";
import { backfillSettledPlatformBenchmarkPicks } from "@/lib/benchmark/backfill-settled-picks";
import {
  benchmarkServiceClient,
  type PlatformBenchmarkPickRow,
} from "@/lib/benchmark/db";
import { settleOpenPlatformPicks } from "@/lib/benchmark/settle-open-picks";
import {
  buildBenchmarkCompareSeries,
  type BenchmarkSeriesPoint,
} from "@/lib/benchmark/series";
import { syncOpenPlatformPicksFromOddsHistory } from "@/lib/benchmark/sync-open-from-odds-history";
import { syncPlatformBenchmarkPicks } from "@/lib/benchmark/sync-qualifying-picks";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import {
  loadTopValuePicksCached,
  type PlatformTopValuePick,
} from "@/lib/benchmark/top-value-picks";
import {
  benchmarkWindowRange,
  settledAtInWindow,
  type BenchmarkWindow,
} from "@/lib/benchmark/windows";
import {
  portfolioServiceClient,
  type PortfolioPositionRow,
} from "@/lib/portfolio/db";

export type BenchmarkCompareResult = {
  window: BenchmarkWindow;
  from: string;
  to: string;
  platform: BenchmarkAggregate;
  you: BenchmarkAggregate;
  series: BenchmarkSeriesPoint[];
  topValuePicks: PlatformTopValuePick[];
  valueUnlocked: boolean;
};

const SETTLED_BACKFILL_COOLDOWN_MS = 5 * 60 * 1000;
let lastSettledBackfillAt = 0;

/**
 * Independently aggregate platform ledger + owner-scoped portfolio for a window.
 * Never joins the two tables in SQL.
 *
 * Platform Open = append-only ledger rows still open (including picks that
 * qualified on earlier odds and no longer appear on today's /value board).
 */
export async function loadBenchmarkCompare(input: {
  userId: string;
  window: BenchmarkWindow;
  now?: Date;
  plan?: string | null;
  role?: string | null;
}): Promise<BenchmarkCompareResult> {
  const range = benchmarkWindowRange(input.window, input.now ?? new Date());
  const platformClient = benchmarkServiceClient();
  const portfolioClient = portfolioServiceClient();

  if (!platformClient || !portfolioClient) {
    throw new Error("Database is not configured.");
  }

  // 1) Freeze anything that qualifies on today's board.
  const sync = await syncPlatformBenchmarkPicks();
  if (sync.errors.length) {
    console.warn("[benchmark/compare] sync warnings:", sync.errors.join("; "));
  }

  // 2) Also freeze picks that qualified on earlier odds snapshots (odds moved).
  const hist = await syncOpenPlatformPicksFromOddsHistory();
  if (hist.errors.length) {
    console.warn(
      "[benchmark/compare] odds-history sync warnings:",
      hist.errors.join("; ")
    );
  }

  const nowMs = Date.now();
  if (nowMs - lastSettledBackfillAt > SETTLED_BACKFILL_COOLDOWN_MS) {
    lastSettledBackfillAt = nowMs;
    try {
      await backfillSettledPlatformBenchmarkPicks({ lookbackDays: 14 });
      await settleOpenPlatformPicks();
    } catch (err) {
      console.warn("[benchmark/compare] settled backfill skipped", err);
    }
  }

  const [platformSettledRes, platformOpenRes, portfolioRes, topValuePicks] =
    await Promise.all([
      platformClient
        .from("platform_benchmark_picks")
        .select("status,hit,pnl,stake,book_odds,settled_at")
        .eq("status", "settled")
        .gte("settled_at", range.fromIso)
        .lte("settled_at", range.toIso),
      platformClient
        .from("platform_benchmark_picks")
        .select("id,book_odds")
        .eq("status", "open"),
      portfolioClient
        .from("user_portfolio_positions")
        .select("status,hit,pnl,stake,book_odds,settled_at")
        .eq("user_id", input.userId)
        .is("anonymized_at", null)
        .in("status", ["open", "settled", "void"]),
      loadTopValuePicksCached(5),
    ]);

  if (platformSettledRes.error) throw new Error(platformSettledRes.error.message);
  if (platformOpenRes.error) throw new Error(platformOpenRes.error.message);
  if (portfolioRes.error) throw new Error(portfolioRes.error.message);

  const platformSettled = (platformSettledRes.data ?? []) as Pick<
    PlatformBenchmarkPickRow,
    "status" | "hit" | "pnl" | "stake" | "book_odds" | "settled_at"
  >[];
  const platformOpen = (platformOpenRes.data ?? []) as Pick<
    PlatformBenchmarkPickRow,
    "id" | "book_odds"
  >[];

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
  const youOpenCount = youOpen.length;
  const entitlements = await getUserEntitlements(input.userId, {
    role: input.role ?? "user",
  });
  const valueUnlocked = Boolean(entitlements?.features.allowHomeOraclePicks);

  return {
    window: input.window,
    from: range.fromIso,
    to: range.toIso,
    platform: buildBenchmarkAggregate(
      platformSettled,
      platformOpen.length,
      [...platformSettled, ...platformOpen]
    ),
    you: buildBenchmarkAggregate(youSettled, youOpenCount, [
      ...youSettled,
      ...youOpen,
    ]),
    series: buildBenchmarkCompareSeries(platformSettled, youSettled),
    topValuePicks: valueUnlocked ? topValuePicks : [],
    valueUnlocked,
  };
}
