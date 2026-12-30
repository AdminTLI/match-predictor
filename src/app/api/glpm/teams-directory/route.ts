import { NextResponse } from "next/server";
import { guardProductApi } from "@/lib/auth/product-guard";
import { loadTeamsDirectoryCached } from "@/lib/glpm/teams-directory";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await guardProductApi(req, {
    route: "/api/glpm/teams-directory",
    limit: 40,
    windowMs: 60_000,
    feature: "allowTeams",
  });
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const competitionRaw = url.searchParams.get("competitionId");
  const competitionId = competitionRaw ? Number(competitionRaw) : null;
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();

  const payload = await loadTeamsDirectoryCached(competitionId);
  const clubs = q
    ? payload.clubs.filter((club) => club.name.toLowerCase().includes(q))
    : payload.clubs;

  return NextResponse.json({ ...payload, clubs }, { headers: { "Cache-Control": "private, no-store" } });
}
