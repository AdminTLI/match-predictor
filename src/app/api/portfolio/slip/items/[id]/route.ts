import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import {
  ensureDefaultBookmakers,
  portfolioServiceClient,
  type BetSlipItemRow,
} from "@/lib/portfolio/db";
import { mapSlipItem } from "@/lib/portfolio/mappers";
import { parsePositiveOdds, parsePositiveStake } from "@/lib/portfolio/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function asRecord(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  return body as Record<string, unknown>;
}

/**
 * Patch an existing slip line by id only.
 * Do not upsert by match/row - that recreates deleted lines after commit and
 * can produce a second portfolio position at the edited stake.
 */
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

  const r = asRecord(body);
  if (!r) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (r.stake !== undefined) {
    const stake = parsePositiveStake(r.stake);
    if (stake == null) {
      return NextResponse.json({ error: "stake must be > 0" }, { status: 400 });
    }
    patch.stake = stake;
  }
  if (r.bookOdds !== undefined) {
    const bookOdds = parsePositiveOdds(r.bookOdds);
    if (bookOdds == null) {
      return NextResponse.json({ error: "bookOdds must be > 1" }, { status: 400 });
    }
    patch.book_odds = bookOdds;
  }
  if (r.bookmakerKey !== undefined) {
    if (typeof r.bookmakerKey !== "string" || !r.bookmakerKey.trim()) {
      return NextResponse.json({ error: "bookmakerKey invalid" }, { status: 400 });
    }
    const bookmakerKey = r.bookmakerKey.trim().slice(0, 80);
    const books = await ensureDefaultBookmakers(client, owner.owner.userId);
    const enabled = books.some((b) => b.key === bookmakerKey && b.is_enabled);
    if (!enabled) {
      return NextResponse.json(
        { error: "bookmakerKey is not enabled on your profile" },
        { status: 400 }
      );
    }
    patch.bookmaker_key = bookmakerKey;
  }

  if (Object.keys(patch).length <= 1) {
    return NextResponse.json({ error: "No changes" }, { status: 400 });
  }

  try {
    const { data, error } = await client
      .from("user_bet_slip_items")
      .update(patch)
      .eq("user_id", owner.owner.userId)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ item: mapSlipItem(data as BetSlipItemRow) });
  } catch (err) {
    console.error("[portfolio/slip/items/:id] PATCH", err);
    return NextResponse.json({ error: "Failed to update slip item" }, { status: 500 });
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

  try {
    const { error, count } = await client
      .from("user_bet_slip_items")
      .delete({ count: "exact" })
      .eq("user_id", owner.owner.userId)
      .eq("id", id);

    if (error) throw new Error(error.message);
    if (!count) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[portfolio/slip/items/:id] DELETE", err);
    return NextResponse.json({ error: "Failed to remove slip item" }, { status: 500 });
  }
}
