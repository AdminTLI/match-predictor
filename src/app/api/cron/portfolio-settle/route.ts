import { NextResponse, type NextRequest } from "next/server";
import { isCronBearerAuthorized } from "@/lib/auth/cron-secret";
import { backfillSettledPlatformBenchmarkPicks } from "@/lib/benchmark/backfill-settled-picks";
import { settleOpenPlatformPicks } from "@/lib/benchmark/settle-open-picks";
import { syncOpenPlatformPicksFromOddsHistory } from "@/lib/benchmark/sync-open-from-odds-history";
import { syncPlatformBenchmarkPicks } from "@/lib/benchmark/sync-qualifying-picks";
import {
  anonymizeExpiredArchivedPositions,
  settleOpenPortfolioPositions,
} from "@/lib/portfolio/settle-open-positions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  if (!isCronBearerAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settle = await settleOpenPortfolioPositions();
  const anonymize = await anonymizeExpiredArchivedPositions(30);
  const platformSync = await syncPlatformBenchmarkPicks();
  const platformHistory = await syncOpenPlatformPicksFromOddsHistory();
  const platformBackfill = await backfillSettledPlatformBenchmarkPicks({
    lookbackDays: 14,
  });
  const platform = await settleOpenPlatformPicks();

  return NextResponse.json({
    ok: true,
    settle,
    anonymize,
    platformSync,
    platformHistory,
    platformBackfill,
    platform,
  });
}

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("run") !== "true") {
    return NextResponse.json({
      ok: true,
      message:
        "POST or GET ?run=true with cron Bearer secret to settle portfolio positions, platform benchmark picks, and anonymize expired archive rows",
    });
  }
  return POST(request);
}
