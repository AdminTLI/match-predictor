import { NextResponse, type NextRequest } from "next/server";
import { isCronBearerAuthorized } from "@/lib/auth/cron-secret";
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

  return NextResponse.json({
    ok: true,
    settle,
    anonymize,
  });
}

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("run") !== "true") {
    return NextResponse.json({
      ok: true,
      message:
        "POST or GET ?run=true with cron Bearer secret to settle portfolio positions and anonymize expired archive rows",
    });
  }
  return POST(request);
}
