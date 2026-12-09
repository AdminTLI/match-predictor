import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { portfolioServiceClient, type PortfolioPositionRow } from "@/lib/portfolio/db";
import { mapPosition } from "@/lib/portfolio/mappers";
import { parsePositiveOdds, parsePositiveStake } from "@/lib/portfolio/schemas";
import { positionPnl } from "@/lib/portfolio/settle-value-board-row";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const EDITABLE_STATUSES = ["open", "settled", "void"] as const;

export async function PATCH(request: NextRequest, ctx: Ctx) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const r = body as Record<string, unknown>;
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (r.bookOdds !== undefined) {
    const odds = parsePositiveOdds(r.bookOdds);
    if (odds == null) return NextResponse.json({ error: "bookOdds invalid" }, { status: 400 });
    patch.book_odds = odds;
  }
  if (r.stake !== undefined) {
    const stake = parsePositiveStake(r.stake);
    if (stake == null) return NextResponse.json({ error: "stake invalid" }, { status: 400 });
    patch.stake = stake;
  }
  if (r.bookmakerKey !== undefined) {
    if (typeof r.bookmakerKey !== "string" || !r.bookmakerKey.trim()) {
      return NextResponse.json({ error: "bookmakerKey invalid" }, { status: 400 });
    }
    patch.bookmaker_key = r.bookmakerKey.trim().slice(0, 80);
  }

  if (Object.keys(patch).length <= 1) {
    return NextResponse.json({ error: "No changes" }, { status: 400 });
  }

  try {
    const { data: existing, error: fetchErr } = await client
      .from("user_portfolio_positions")
      .select("*")
      .eq("user_id", owner.owner.userId)
      .eq("id", id)
      .in("status", [...EDITABLE_STATUSES])
      .is("anonymized_at", null)
      .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message);
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const row = existing as PortfolioPositionRow;
    const nextOdds =
      patch.book_odds !== undefined ? Number(patch.book_odds) : Number(row.book_odds);
    const nextStake =
      patch.stake !== undefined ? Number(patch.stake) : Number(row.stake);

    if (
      (patch.book_odds !== undefined || patch.stake !== undefined) &&
      row.status === "settled" &&
      row.hit != null
    ) {
      patch.pnl = positionPnl(Boolean(row.hit), nextStake, nextOdds);
    } else if (
      (patch.book_odds !== undefined || patch.stake !== undefined) &&
      row.status === "void"
    ) {
      patch.pnl = 0;
    }

    const { data, error } = await client
      .from("user_portfolio_positions")
      .update(patch)
      .eq("user_id", owner.owner.userId)
      .eq("id", id)
      .in("status", [...EDITABLE_STATUSES])
      .is("anonymized_at", null)
      .select("*")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ position: mapPosition(data as PortfolioPositionRow) });
  } catch (err) {
    console.error("[portfolio/positions/:id] PATCH", err);
    return NextResponse.json({ error: "Failed to update position" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, ctx: Ctx) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  const { id } = await ctx.params;
  const hard = request.nextUrl.searchParams.get("hard") === "1";

  try {
    if (hard) {
      // Immediate anonymize (permanent for user).
      const { data, error } = await client
        .from("user_portfolio_positions")
        .update({
          user_id: null,
          home_team_name: null,
          away_team_name: null,
          anonymized_at: new Date().toISOString(),
          status: "archived",
          archived_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", owner.owner.userId)
        .eq("id", id)
        .is("anonymized_at", null)
        .select("id")
        .maybeSingle();

      if (error) throw new Error(error.message);
      if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
      return NextResponse.json({ ok: true, anonymized: true });
    }

    const { data, error } = await client
      .from("user_portfolio_positions")
      .update({
        status: "archived",
        archived_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", owner.owner.userId)
      .eq("id", id)
      .in("status", ["open", "settled", "void"])
      .is("anonymized_at", null)
      .select("*")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ position: mapPosition(data as PortfolioPositionRow) });
  } catch (err) {
    console.error("[portfolio/positions/:id] DELETE", err);
    return NextResponse.json({ error: "Failed to archive position" }, { status: 500 });
  }
}
