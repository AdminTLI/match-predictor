import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/require-session";
import { tryCreateServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "private, no-store");
    return auth.response;
  }
  const supabase = tryCreateServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: "Missing service client" }, { status: 503, headers: PRIVATE_NO_STORE });
  }
  const { data, error } = await supabase
    .from("glpm_availability_overrides")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500, headers: PRIVATE_NO_STORE });
  }
  return NextResponse.json({ rows: data ?? [] }, { headers: PRIVATE_NO_STORE });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "private, no-store");
    return auth.response;
  }
  const supabase = tryCreateServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: "Missing service client" }, { status: 503, headers: PRIVATE_NO_STORE });
  }
  const body = (await request.json()) as {
    teamSmId?: number;
    playerSmId?: number | null;
    matchSmId?: number | null;
    kind?: "availability" | "lineup";
    status?: string | null;
    lineupJson?: unknown;
    sourceUrl?: string;
    note?: string | null;
    expiresAt?: string | null;
  };
  const teamSmId = Number(body.teamSmId);
  if (!Number.isFinite(teamSmId) || !body.sourceUrl || !body.kind) {
    return NextResponse.json(
      { error: "teamSmId, kind, and sourceUrl are required" },
      { status: 400, headers: PRIVATE_NO_STORE }
    );
  }

  let expiresAt = body.expiresAt ?? null;
  if (!expiresAt && body.matchSmId) {
    const { data: match } = await supabase
      .from("glpm_matches")
      .select("kickoff_at")
      .eq("sm_id", body.matchSmId)
      .maybeSingle();
    expiresAt = match?.kickoff_at ?? null;
  }
  if (!expiresAt) {
    const { data: nextMatch } = await supabase
      .from("glpm_matches")
      .select("kickoff_at")
      .or(`home_team_sm_id.eq.${teamSmId},away_team_sm_id.eq.${teamSmId}`)
      .is("home_score", null)
      .gte("kickoff_at", new Date().toISOString())
      .order("kickoff_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    expiresAt = nextMatch?.kickoff_at ?? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  }

  const { data, error } = await supabase
    .from("glpm_availability_overrides")
    .insert({
      team_sm_id: teamSmId,
      player_sm_id: body.playerSmId ?? null,
      match_sm_id: body.matchSmId ?? null,
      kind: body.kind,
      status: body.status ?? null,
      lineup_json: body.lineupJson ?? null,
      source_url: body.sourceUrl,
      author: auth.session.sub,
      note: body.note ?? null,
      expires_at: expiresAt,
      audit: {
        createdBy: auth.session.sub,
        createdAt: new Date().toISOString(),
        label: "Manually verified",
      },
    })
    .select("*")
    .maybeSingle();
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500, headers: PRIVATE_NO_STORE });
  }
  return NextResponse.json({ row: data }, { headers: PRIVATE_NO_STORE });
}
