import { NextResponse, type NextRequest } from "next/server";
import {
  loadOddsWeekCurve,
  parseOddsCurveFamily,
} from "@/lib/admin/odds-week-curve";
import { requireAdmin } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = {
  "Cache-Control": "private, no-store",
};

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "private, no-store");
    return auth.response;
  }

  const windowHoursRaw = Number(
    request.nextUrl.searchParams.get("windowHours") ?? "168"
  );
  const windowHours =
    Number.isFinite(windowHoursRaw) && windowHoursRaw > 0
      ? Math.min(windowHoursRaw, 336)
      : 168;
  const family = parseOddsCurveFamily(
    request.nextUrl.searchParams.get("family")
  );

  try {
    const payload = await loadOddsWeekCurve({ windowHours, family });
    return NextResponse.json(payload, { headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error("[admin/odds-week-curve]", err);
    return NextResponse.json(
      { error: "Failed to load odds week curve" },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
