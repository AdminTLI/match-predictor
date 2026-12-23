import { NextResponse } from "next/server";
import { guardProductApi } from "@/lib/auth/product-guard";
import { loadTeamAvailability, hasAbsenceInSquad } from "@/lib/glpm/availability";
import { resolveTeamDefaultXi } from "@/lib/glpm/resolve-default-xi";
import { tryCreateServiceClient, createServerClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

function getClient() {
  return tryCreateServiceClient() ?? createServerClient();
}

export async function GET(req: Request) {
  const auth = await guardProductApi(req, {
    route: "/api/glpm/availability",
    limit: 40,
    windowMs: 60_000,
    feature: "allowPredictCore",
    allowUnpaidPartial: true,
  });
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const homeTeamSmId = Number(url.searchParams.get("homeTeamSmId"));
  const awayTeamSmId = Number(url.searchParams.get("awayTeamSmId"));
  const seasonIdRaw = url.searchParams.get("seasonId");
  const seasonId = seasonIdRaw ? Number(seasonIdRaw) : null;
  if (!Number.isFinite(homeTeamSmId) || !Number.isFinite(awayTeamSmId)) {
    return NextResponse.json({ error: "homeTeamSmId and awayTeamSmId are required" }, { status: 400 });
  }

  const client = getClient();
  const [homeAvail, awayAvail, homeXi, awayXi, teams] = await Promise.all([
    loadTeamAvailability(client, homeTeamSmId),
    loadTeamAvailability(client, awayTeamSmId),
    resolveTeamDefaultXi(client, { teamSmId: homeTeamSmId, seasonId }),
    resolveTeamDefaultXi(client, { teamSmId: awayTeamSmId, seasonId }),
    client.from("glpm_teams").select("sm_id,name").in("sm_id", [homeTeamSmId, awayTeamSmId]),
  ]);
  const names = new Map((teams.data ?? []).map((t) => [t.sm_id, t.name] as const));

  const pack = (
    teamSmId: number,
    availability: typeof homeAvail,
    xi: typeof homeXi
  ) => {
    const squad = [
      ...xi.players.map((p) => p.playerSmId),
      ...availability.players.map((p) => p.playerSmId),
    ];
    return {
      teamSmId,
      teamName: names.get(teamSmId) ?? `Team ${teamSmId}`,
      statusLabel: availability.statusLabel,
      injuryIcon: hasAbsenceInSquad(availability, squad) || availability.players.length > 0,
    };
  };

  return NextResponse.json(
    {
      home: pack(homeTeamSmId, homeAvail, homeXi),
      away: pack(awayTeamSmId, awayAvail, awayXi),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
