import { NextRequest, NextResponse } from "next/server";
import { isGlpmCronAuthorized } from "@/lib/glpm/sportmonks/cronRoute";
import { runProplineTotoWarm } from "@/lib/propline/warm";
import { PROPLINE_WARM_UTC_HOURS } from "@/lib/propline/config";

export const runtime = "nodejs";
export const maxDuration = 60;

const HINT = `GET|POST /api/cron/propline-toto-warm?run=true - warms PropLine Toto + Pinnacle for seven GLPM leagues (La Liga + Eerste included; 1 credit/league). Toto preferred; Pinnacle fills AH/EH and full core when Toto is empty. Ekstraklasa is not on PropLine (HTML upload). UTC slots ${PROPLINE_WARM_UTC_HOURS.join("/")}. Pass force=true to ignore the hour gate; refresh=true to bypass api_cache. Board reads use DB only (0 PropLine calls).`;

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}

async function handle(request: NextRequest) {
  if (!isGlpmCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (request.nextUrl.searchParams.get("run") !== "true") {
    return NextResponse.json({ ok: true, hint: HINT });
  }

  const force = request.nextUrl.searchParams.get("force") === "true";
  const refresh = request.nextUrl.searchParams.get("refresh") === "true";
  const sportKey = request.nextUrl.searchParams.get("sportKey") ?? undefined;

  try {
    const result = await runProplineTotoWarm({ force, refresh, sportKey });
    return NextResponse.json({ ...result, hint: HINT });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        hint: HINT,
      },
      { status: 500 }
    );
  }
}
