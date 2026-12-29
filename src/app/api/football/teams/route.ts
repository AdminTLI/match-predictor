import { NextRequest, NextResponse } from "next/server";
import { guardProductApi } from "@/lib/auth/product-guard";
import { lookupTeams } from "@/lib/api/football-lookup";
import type { EntityType } from "@/lib/types/football-lookup";

export async function GET(request: NextRequest) {
  const guard = await guardProductApi(request, {
    route: "football-teams",
    limit: 60,
    windowMs: 60_000,
    feature: "allowTeams",
  });
  if (!guard.ok) return guard.response;

  const leagueId = Number(request.nextUrl.searchParams.get("league"));
  if (!Number.isFinite(leagueId)) {
    return NextResponse.json({ error: "Missing or invalid league parameter" }, { status: 400 });
  }

  const entityTypeParam = request.nextUrl.searchParams.get("entityType");
  const entityType: EntityType | undefined =
    entityTypeParam === "national" ? "national" : entityTypeParam === "club" ? "club" : undefined;

  try {
    const teams = await lookupTeams(leagueId, entityType);
    return NextResponse.json({ teams });
  } catch (error) {
    console.error("Failed to load teams:", error);
    return NextResponse.json({ error: "Failed to load teams" }, { status: 500 });
  }
}
