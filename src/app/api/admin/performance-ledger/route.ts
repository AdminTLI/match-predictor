import { NextResponse, type NextRequest } from "next/server";
import { loadPerformanceLedger } from "@/lib/admin/performance-ledger";
import { parseAdminReliabilityMin } from "@/lib/admin/reliability-lane";
import { parseAdminWindow } from "@/lib/admin/windows";
import { requireAdmin } from "@/lib/auth/require-session";
import { refreshPlatformLedger } from "@/lib/benchmark/refresh-ledger";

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
    await refreshPlatformLedger();
  } catch (err) {
    console.warn("[admin/performance-ledger] ledger refresh skipped", err);
  }

  try {
    const payload = await loadPerformanceLedger({ window, reliabilityMin });
    return NextResponse.json(payload, { headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error("[admin/performance-ledger]", err);
    return NextResponse.json(
      { error: "Failed to load performance ledger" },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
