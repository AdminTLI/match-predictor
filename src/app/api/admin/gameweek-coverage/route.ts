import { NextResponse, type NextRequest } from "next/server";
import { loadGameweekCoverage } from "@/lib/admin/gameweek-coverage";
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

  const raw = request.nextUrl.searchParams.get("seasonId");
  const seasonId = raw != null && raw !== "" ? Number(raw) : null;

  try {
    const payload = await loadGameweekCoverage({
      seasonId: Number.isFinite(seasonId as number) ? seasonId : null,
    });
    return NextResponse.json(payload, { headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error("[admin/gameweek-coverage]", err);
    return NextResponse.json(
      { error: "Failed to load gameweek coverage" },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
