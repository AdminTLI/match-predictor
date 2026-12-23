import { NextRequest, NextResponse } from "next/server";
import { isCronBearerAuthorized } from "@/lib/auth/cron-secret";
import { backfillPlayerMatchXg } from "@/lib/glpm/sportmonks/backfillPlayerXg";
import { refreshNearMatchAvailability } from "@/lib/glpm/sportmonks/refreshAvailability";
import { tryCreateServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const maxDuration = 800;

export async function GET(request: NextRequest) {
  if (!isCronBearerAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = tryCreateServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: "Missing service client" }, { status: 503 });
  }
  const dryRun = request.nextUrl.searchParams.get("dryRun") === "true";
  const availability = await refreshNearMatchAvailability({ supabase, dryRun });
  const playerXg = await backfillPlayerMatchXg({ supabase, dryRun, limit: 40 });
  return NextResponse.json({ availability, playerXg });
}
