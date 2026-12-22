import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { requireBillingFeature } from "@/lib/billing/require-feature";
import { isFinishedScoreboardRow } from "@/lib/glpm/live-scores/board";
import { portfolioServiceClient, type MatchFollowRow } from "@/lib/portfolio/db";
import { mapFollow } from "@/lib/portfolio/mappers";
import { parseFollowUpsert } from "@/lib/portfolio/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const gate = await requireBillingFeature(
    owner.owner.userId,
    owner.owner.role,
    "allowTrackMatches"
  );
  if (!gate.ok) return gate.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  try {
    const { data, error } = await client
      .from("user_match_follows")
      .select("*")
      .eq("user_id", owner.owner.userId)
      .order("kickoff_at", { ascending: true, nullsFirst: false });

    if (error) throw new Error(error.message);
    return NextResponse.json({
      follows: ((data ?? []) as MatchFollowRow[]).map(mapFollow),
    });
  } catch (err) {
    console.error("[portfolio/follows] GET", err);
    return NextResponse.json({ error: "Failed to load follows" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const gate = await requireBillingFeature(
    owner.owner.userId,
    owner.owner.role,
    "allowTrackMatches"
  );
  if (!gate.ok) return gate.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = parseFollowUpsert(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const { data: fixture, error: fixtureError } = await client
      .from("glpm_matches")
      .select("sm_id,state_id,status,kickoff_at,home_score,away_score")
      .eq("sm_id", parsed.data.matchSmId)
      .maybeSingle();

    if (fixtureError) throw new Error(fixtureError.message);
    if (
      fixture &&
      isFinishedScoreboardRow({
        sm_id: fixture.sm_id,
        state_id: fixture.state_id,
        status: fixture.status,
        kickoff_at: fixture.kickoff_at,
        home_score: fixture.home_score,
        away_score: fixture.away_score,
      })
    ) {
      return NextResponse.json(
        { error: "Finished matches cannot be followed." },
        { status: 400 }
      );
    }

    // Ignore any client-supplied user id fields.
    const row = {
      user_id: owner.owner.userId,
      match_sm_id: parsed.data.matchSmId,
      league_sm_id: parsed.data.leagueSmId,
      home_team_name: parsed.data.homeTeamName,
      away_team_name: parsed.data.awayTeamName,
      kickoff_at: parsed.data.kickoffAt,
      source: parsed.data.source,
    };

    const { data, error } = await client
      .from("user_match_follows")
      .upsert(row, { onConflict: "user_id,match_sm_id" })
      .select("*")
      .single();

    if (error) throw new Error(error.message);
    return NextResponse.json({ follow: mapFollow(data as MatchFollowRow) }, { status: 201 });
  } catch (err) {
    console.error("[portfolio/follows] POST", err);
    return NextResponse.json({ error: "Failed to follow match" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  const matchSmIdRaw = request.nextUrl.searchParams.get("matchSmId");
  const matchSmId = matchSmIdRaw ? Number(matchSmIdRaw) : NaN;
  if (!Number.isInteger(matchSmId) || matchSmId <= 0) {
    return NextResponse.json({ error: "matchSmId is required" }, { status: 400 });
  }

  try {
    const { error, count } = await client
      .from("user_match_follows")
      .delete({ count: "exact" })
      .eq("user_id", owner.owner.userId)
      .eq("match_sm_id", matchSmId);

    if (error) throw new Error(error.message);
    if (!count) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[portfolio/follows] DELETE", err);
    return NextResponse.json({ error: "Failed to unfollow match" }, { status: 500 });
  }
}
