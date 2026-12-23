import { NextResponse } from "next/server";
import { guardProductApi } from "@/lib/auth/product-guard";
import { loadTeamIdentity } from "@/lib/glpm/team-identity";
import { tryCreateServiceClient, createServerClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await guardProductApi(req, {
    route: "/api/glpm/team-identity",
    limit: 40,
    windowMs: 60_000,
    feature: "allowPredictCore",
    allowUnpaidPartial: true,
  });
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const teamSmId = Number(url.searchParams.get("teamSmId"));
  const seasonRaw = url.searchParams.get("seasonId");
  const seasonId = seasonRaw ? Number(seasonRaw) : null;
  const competitionRaw = url.searchParams.get("competitionId");
  const competitionId = competitionRaw ? Number(competitionRaw) : null;
  if (!Number.isFinite(teamSmId)) {
    return NextResponse.json({ error: "teamSmId is required" }, { status: 400 });
  }

  const client = tryCreateServiceClient() ?? createServerClient();
  const payload = await loadTeamIdentity(client, {
    teamSmId,
    seasonId: Number.isFinite(seasonId as number) ? seasonId : null,
    competitionId: Number.isFinite(competitionId as number) ? competitionId : null,
  });
  if (!payload) return NextResponse.json({ error: "Team not found" }, { status: 404 });

  if (!auth.entitlements.features.allowPredictCore) {
    return NextResponse.json(
      {
        ...payload,
        vsStyle: [],
        players: payload.players.map((p) => ({ ...p, xg: null, xgPer90: null })),
        showSeasonXg: false,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  return NextResponse.json(payload, { headers: { "Cache-Control": "private, no-store" } });
}
