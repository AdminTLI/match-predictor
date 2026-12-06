import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/require-session";
import { refreshNationsLeagueHubSnapshot } from "@/lib/nations-league/hub-load";

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  try {
    const payload = await refreshNationsLeagueHubSnapshot();
    return NextResponse.json({ ok: true, updatedAt: payload?.updatedAt ?? null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "NL hub refresh failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
