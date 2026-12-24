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
  const teamSmIdRaw = url.searchParams.get("teamSmId");
  const teamSlug = url.searchParams.get("teamSlug");
  const seasonRaw = url.searchParams.get("seasonId");
  const seasonId = seasonRaw ? Number(seasonRaw) : null;
  const competitionRaw = url.searchParams.get("competitionId");
  const competitionId = competitionRaw ? Number(competitionRaw) : null;

  const client = tryCreateServiceClient() ?? createServerClient();
  let teamSmId = teamSmIdRaw ? Number(teamSmIdRaw) : NaN;
  if (!Number.isFinite(teamSmId) && teamSlug) {
    const { resolveClubSlugFromDb } = await import("@/lib/glpm/load-club-slugs");
    const resolved = await resolveClubSlugFromDb(client, teamSlug);
    if (resolved) teamSmId = resolved.smId;
  }
  if (!Number.isFinite(teamSmId)) {
    return NextResponse.json({ error: "teamSmId is required" }, { status: 400 });
  }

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
        metrics: {
          ...payload.metrics,
          xgf: null,
          xga: null,
          xgScore: null,
          xpts: null,
          goalsVsXg: null,
        },
        matchXg: payload.matchXg.map((row) => ({ ...row, xgFor: null, xgAgainst: null })),
        seasonProgress: payload.seasonProgress
          ? {
              ...payload.seasonProgress,
              points: payload.seasonProgress.points.map((point) => ({
                ...point,
                xgRank: null,
                momentum: null,
              })),
            }
          : null,
        splits: {
          home: { ...payload.splits.home, xgf: null, xga: null },
          away: { ...payload.splits.away, xgf: null, xga: null },
        },
        players: payload.players.map((p) => ({ ...p, xg: null, xa: null, xgPer90: null })),
        upcoming: payload.upcoming.map((match) => ({ ...match, prediction: null, predictionSource: null })),
        showSeasonXg: false,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  return NextResponse.json(payload, { headers: { "Cache-Control": "private, no-store" } });
}
