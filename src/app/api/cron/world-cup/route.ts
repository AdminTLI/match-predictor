import { NextRequest, NextResponse } from "next/server";
import { isCronBearerAuthorized } from "@/lib/auth/cron-secret";
import { runWorldCupHubRefresh } from "@/lib/world-cup/hub-refresh";

export const runtime = "nodejs";
export const maxDuration = 800;

function isAuthorized(request: NextRequest): boolean {
  return isCronBearerAuthorized(request);
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await runWorldCupHubRefresh("cron");
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("run") !== "true") {
    return NextResponse.json({ ok: true, message: "POST with cron secret to run world-cup sync" });
  }
  return POST(request);
}
