import { NextResponse } from "next/server";
import { guardProductApi } from "@/lib/auth/product-guard";
import { loadWorldCupHubPayload } from "@/lib/world-cup/hub-load";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await guardProductApi(req, {
    route: "/api/world-cup/standings",
    limit: 30,
    windowMs: 60_000,
    feature: "allowTournaments",
  });
  if (!guard.ok) return guard.response;

  const payload = await loadWorldCupHubPayload();
  if (!payload) {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }
  return NextResponse.json({
    groupMatrix: payload.groupMatrix,
    thirdPlaceRanking: payload.thirdPlaceRanking,
    knockoutProjection: payload.knockoutProjection,
    updatedAt: payload.updatedAt,
  });
}
