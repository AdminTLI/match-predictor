import { NextResponse } from "next/server";
import { guardProductApi } from "@/lib/auth/product-guard";
import { fbrefStoreAvailable, listFbrefTeams } from "@/lib/fbref/supabase-store";

export async function GET(request: Request) {
  const guard = await guardProductApi(request, {
    route: "fbref-teams",
    limit: 40,
    windowMs: 60_000,
    feature: "allowTeams",
  });
  if (!guard.ok) return guard.response;

  if (!fbrefStoreAvailable()) {
    return NextResponse.json(
      {
        error:
          "Supabase service role not configured. Set SUPABASE_SERVICE_ROLE_KEY in .env.local.",
      },
      { status: 503 }
    );
  }
  try {
    const teams = await listFbrefTeams();
    return NextResponse.json({ teams, count: teams.length });
  } catch (error) {
    console.error("fbref teams:", error);
    return NextResponse.json({ error: "Failed to load FBref teams" }, { status: 500 });
  }
}
