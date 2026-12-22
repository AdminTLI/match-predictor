import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { requireBillingFeature } from "@/lib/billing/require-feature";
import {
  ensureDefaultBookmakers,
  portfolioServiceClient,
  type BetSlipItemRow,
} from "@/lib/portfolio/db";
import { mapSlipItem } from "@/lib/portfolio/mappers";
import { parseSlipItemUpsert } from "@/lib/portfolio/schemas";

export const dynamic = "force-dynamic";

export async function PUT(request: NextRequest) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const gate = await requireBillingFeature(
    owner.owner.userId,
    owner.owner.role,
    "allowPortfolio"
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

  const parsed = parseSlipItemUpsert(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const books = await ensureDefaultBookmakers(client, owner.owner.userId);
    const enabled = books.some(
      (b) => b.key === parsed.data.bookmakerKey && b.is_enabled
    );
    if (!enabled) {
      return NextResponse.json(
        { error: "bookmakerKey is not enabled on your profile" },
        { status: 400 }
      );
    }

    const row = {
      user_id: owner.owner.userId,
      match_sm_id: parsed.data.matchSmId,
      league_sm_id: parsed.data.leagueSmId,
      home_team_name: parsed.data.homeTeamName,
      away_team_name: parsed.data.awayTeamName,
      kickoff_at: parsed.data.kickoffAt,
      row_id: parsed.data.rowId,
      market_label: parsed.data.marketLabel,
      family: parsed.data.family,
      market_key: parsed.data.marketKey,
      bookmaker_key: parsed.data.bookmakerKey,
      book_odds: parsed.data.bookOdds,
      stake: parsed.data.stake,
      model_prob: parsed.data.modelProb,
      fair_odds: parsed.data.fairOdds,
      source: parsed.data.source,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await client
      .from("user_bet_slip_items")
      .upsert(row, { onConflict: "user_id,match_sm_id,row_id" })
      .select("*")
      .single();

    if (error) throw new Error(error.message);

    // Adding a slip event also follows the match (upcoming + live star).
    const { error: followError } = await client.from("user_match_follows").upsert(
      {
        user_id: owner.owner.userId,
        match_sm_id: parsed.data.matchSmId,
        league_sm_id: parsed.data.leagueSmId,
        home_team_name: parsed.data.homeTeamName,
        away_team_name: parsed.data.awayTeamName,
        kickoff_at: parsed.data.kickoffAt,
        source: parsed.data.source,
      },
      { onConflict: "user_id,match_sm_id" }
    );
    if (followError) {
      console.error("[portfolio/slip/items] follow upsert", followError);
    }

    return NextResponse.json({ item: mapSlipItem(data as BetSlipItemRow) });
  } catch (err) {
    console.error("[portfolio/slip/items] PUT", err);
    return NextResponse.json({ error: "Failed to upsert slip item" }, { status: 500 });
  }
}
