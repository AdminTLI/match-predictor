import { NextRequest, NextResponse } from "next/server";
import { isCronBearerAuthorized } from "@/lib/auth/cron-secret";
import { refreshGlpmHomeHubPacks } from "@/lib/glpm/home-hub-refresh";

export const runtime = "nodejs";
export const maxDuration = 800;

function isAuthorized(request: NextRequest): boolean {
  return isCronBearerAuthorized(request);
}

async function run() {
  const result = await refreshGlpmHomeHubPacks();
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return run();
}

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("run") !== "true") {
    return NextResponse.json({
      ok: true,
      message:
        "POST or GET ?run=true with cron secret to rebuild GLPM home hub snapshot packs",
    });
  }
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return run();
}
