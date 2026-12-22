import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { requireBillingFeature } from "@/lib/billing/require-feature";
import {
  portfolioServiceClient,
  type BetSlipItemRow,
  type PortfolioPositionRow,
} from "@/lib/portfolio/db";
import { mapPosition } from "@/lib/portfolio/mappers";
import { parseCommitSlip } from "@/lib/portfolio/schemas";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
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

  let body: unknown = {};
  try {
    if (request.headers.get("content-type")?.includes("application/json")) {
      body = await request.json();
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = parseCommitSlip(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    let slipQuery = client
      .from("user_bet_slip_items")
      .select("*")
      .eq("user_id", owner.owner.userId);

    if (parsed.data.itemIds?.length) {
      slipQuery = slipQuery.in("id", parsed.data.itemIds);
    }

    const { data: slipRows, error: slipError } = await slipQuery;
    if (slipError) throw new Error(slipError.message);

    const items = (slipRows ?? []) as BetSlipItemRow[];
    if (!items.length) {
      return NextResponse.json({ error: "Slip is empty" }, { status: 400 });
    }

    const overrides = new Map(
      (parsed.data.lines ?? []).map((line) => [line.id, line] as const)
    );

    const now = new Date().toISOString();
    const inserts = items.map((item) => {
      const line = overrides.get(item.id);
      return {
        user_id: owner.owner.userId,
        match_sm_id: item.match_sm_id,
        league_sm_id: item.league_sm_id,
        home_team_name: item.home_team_name,
        away_team_name: item.away_team_name,
        kickoff_at: item.kickoff_at,
        row_id: item.row_id,
        market_label: item.market_label,
        family: item.family,
        market_key: item.market_key,
        bookmaker_key: line?.bookmakerKey ?? item.bookmaker_key,
        book_odds: line?.bookOdds ?? item.book_odds,
        // Prefer the stake typed in the bet slip over the DB default (€1).
        stake: line?.stake ?? item.stake,
        model_prob: item.model_prob,
        fair_odds: item.fair_odds,
        status: "open",
        source: item.source,
        created_at: now,
        updated_at: now,
      };
    });

    const { data: created, error: insertError } = await client
      .from("user_portfolio_positions")
      .insert(inserts)
      .select("*");

    if (insertError) throw new Error(insertError.message);

    const ids = items.map((i) => i.id);
    const { error: deleteError } = await client
      .from("user_bet_slip_items")
      .delete()
      .eq("user_id", owner.owner.userId)
      .in("id", ids);

    if (deleteError) throw new Error(deleteError.message);

    // Auto-follow matches from committed lines.
    const followRows = new Map<number, Record<string, unknown>>();
    for (const item of items) {
      if (followRows.has(item.match_sm_id)) continue;
      followRows.set(item.match_sm_id, {
        user_id: owner.owner.userId,
        match_sm_id: item.match_sm_id,
        league_sm_id: item.league_sm_id,
        home_team_name: item.home_team_name,
        away_team_name: item.away_team_name,
        kickoff_at: item.kickoff_at,
        source: item.source,
      });
    }
    if (followRows.size) {
      await client
        .from("user_match_follows")
        .upsert([...followRows.values()], { onConflict: "user_id,match_sm_id" });
    }

    return NextResponse.json({
      positions: ((created ?? []) as PortfolioPositionRow[]).map(mapPosition),
    });
  } catch (err) {
    console.error("[portfolio/positions/commit] POST", err);
    return NextResponse.json({ error: "Failed to commit slip" }, { status: 500 });
  }
}
