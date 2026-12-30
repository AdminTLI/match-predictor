import { NextResponse } from "next/server";
import { guardProductApi } from "@/lib/auth/product-guard";
import { refreshNationsLeagueHubSnapshot } from "@/lib/nations-league/hub-load";
import { expireNationsLeagueHubCache } from "@/lib/nations-league/hub-load-cached";

export async function POST(request: Request) {
  const auth = await guardProductApi(request, {
    route: "/api/nations-league/refresh",
    limit: 6,
    windowMs: 60_000,
    feature: "allowTournaments",
  });
  if (!auth.ok) return auth.response;

  try {
    const payload = await refreshNationsLeagueHubSnapshot();
    expireNationsLeagueHubCache();
    return NextResponse.json({ ok: true, updatedAt: payload?.updatedAt ?? null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "NL hub refresh failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
