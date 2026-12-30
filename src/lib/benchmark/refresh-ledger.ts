import { backfillSettledPlatformBenchmarkPicks } from "@/lib/benchmark/backfill-settled-picks";
import { settleOpenPlatformPicks } from "@/lib/benchmark/settle-open-picks";
import { syncOpenPlatformPicksFromOddsHistory } from "@/lib/benchmark/sync-open-from-odds-history";
import { syncPlatformBenchmarkPicks } from "@/lib/benchmark/sync-qualifying-picks";

const SETTLED_BACKFILL_COOLDOWN_MS = 5 * 60 * 1000;
let lastSettledBackfillAt = 0;

/**
 * Bring the platform ledger up to date between cron runs. Admin only - user
 * pages never read platform performance.
 */
export async function refreshPlatformLedger(): Promise<void> {
  // 1) Freeze anything that qualifies on today's board.
  const sync = await syncPlatformBenchmarkPicks();
  if (sync.errors.length) {
    console.warn("[benchmark/refresh] sync warnings:", sync.errors.join("; "));
  }

  // 2) Also freeze picks that qualified on earlier odds snapshots (odds moved).
  const hist = await syncOpenPlatformPicksFromOddsHistory();
  if (hist.errors.length) {
    console.warn(
      "[benchmark/refresh] odds-history sync warnings:",
      hist.errors.join("; ")
    );
  }

  const nowMs = Date.now();
  if (nowMs - lastSettledBackfillAt > SETTLED_BACKFILL_COOLDOWN_MS) {
    lastSettledBackfillAt = nowMs;
    await backfillSettledPlatformBenchmarkPicks({ lookbackDays: 14 });
    await settleOpenPlatformPicks();
  }
}
