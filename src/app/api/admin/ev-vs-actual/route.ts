import { NextResponse, type NextRequest } from "next/server";
import { loadEvVsActual } from "@/lib/admin/ev-vs-actual";
import { parseAdminReliabilityMin } from "@/lib/admin/reliability-lane";
import { parseAdminWindow } from "@/lib/admin/windows";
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

  const window = parseAdminWindow(request.nextUrl.searchParams.get("window"));
  const reliabilityMin = parseAdminReliabilityMin(
    request.nextUrl.searchParams.get("reliabilityMin")
  );

  try {
    const payload = await loadEvVsActual({ window, reliabilityMin });
    return NextResponse.json(payload, { headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error("[admin/ev-vs-actual]", err);
    return NextResponse.json(
      { error: "Failed to load EV vs actual" },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
