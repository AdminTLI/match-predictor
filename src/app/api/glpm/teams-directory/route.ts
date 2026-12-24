import { NextResponse } from "next/server";
import { guardProductApi } from "@/lib/auth/product-guard";
import { loadTeamsDirectory } from "@/lib/glpm/teams-directory";
import { tryCreateServiceClient, createServerClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await guardProductApi(req, {
    route: "/api/glpm/teams-directory",
    limit: 40,
    windowMs: 60_000,
    allowUnpaidPartial: true,
  });
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const competitionRaw = url.searchParams.get("competitionId");
  const competitionId = competitionRaw ? Number(competitionRaw) : null;
  const q = url.searchParams.get("q");

  const client = tryCreateServiceClient() ?? createServerClient();
  const payload = await loadTeamsDirectory(client, {
    competitionId: Number.isFinite(competitionId as number) ? competitionId : null,
    q,
  });

  return NextResponse.json(payload, { headers: { "Cache-Control": "private, no-store" } });
}
