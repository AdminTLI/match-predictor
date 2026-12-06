import { NextRequest, NextResponse } from "next/server";
import { isCronBearerAuthorized } from "@/lib/auth/cron-secret";
import { runGlpmHomeCardSync } from "@/lib/glpm/home-card-sync";

export const runtime = "nodejs";
export const maxDuration = 800;

function isAuthorized(request: NextRequest): boolean {
  return isCronBearerAuthorized(request);
}

async function run(request: NextRequest) {
  const maxRaw = request.nextUrl.searchParams.get("maxPerCompetition");
  const maxPerCompetition = maxRaw ? Number(maxRaw) : undefined;
  const force = request.nextUrl.searchParams.get("force") === "true";
  const skipVerify = request.nextUrl.searchParams.get("skipVerify") === "true";

  const result = await runGlpmHomeCardSync({
    maxPerCompetition:
      maxPerCompetition != null && Number.isFinite(maxPerCompetition)
        ? maxPerCompetition
        : 24,
    force,
    skipVerify,
  });

  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return run(request);
}

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("run") !== "true") {
    return NextResponse.json({
      ok: true,
      message:
        "POST or GET ?run=true with cron secret to force-refresh GLPM-CX upcoming card predictions, rebuild home hub packs, and verify they match",
    });
  }
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return run(request);
}
