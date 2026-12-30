import { NextRequest, NextResponse } from "next/server";
import { refreshNationsLeagueHubSnapshot } from "@/lib/nations-league/hub-load";
import { expireNationsLeagueHubCache } from "@/lib/nations-league/hub-load-cached";
import { isGlpmCronAuthorized } from "@/lib/glpm/sportmonks/cronRoute";

export const runtime = "nodejs";
export const maxDuration = 800;

export async function POST(request: NextRequest) {
  if (!isGlpmCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const payload = await refreshNationsLeagueHubSnapshot();
    expireNationsLeagueHubCache();
    return NextResponse.json({ ok: true, updatedAt: payload?.updatedAt ?? null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "NL cron failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("run") !== "true") {
    return NextResponse.json({
      ok: true,
      message: "POST with cron secret to run nations-league hub refresh",
    });
  }
  return POST(request);
}
