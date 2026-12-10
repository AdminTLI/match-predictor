import { NextResponse, type NextRequest } from "next/server";
import { loadCalibrationGaps } from "@/lib/admin/calibration-gaps";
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

  try {
    const payload = await loadCalibrationGaps();
    return NextResponse.json(payload, { headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error("[admin/calibration-gaps]", err);
    return NextResponse.json(
      { error: "Failed to load calibration gaps" },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
