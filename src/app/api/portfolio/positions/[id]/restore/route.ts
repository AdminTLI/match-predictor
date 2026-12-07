import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { portfolioServiceClient, type PortfolioPositionRow } from "@/lib/portfolio/db";
import { mapPosition } from "@/lib/portfolio/mappers";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, ctx: Ctx) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  const { id } = await ctx.params;

  try {
    const { data: existing, error: loadError } = await client
      .from("user_portfolio_positions")
      .select("*")
      .eq("user_id", owner.owner.userId)
      .eq("id", id)
      .eq("status", "archived")
      .is("anonymized_at", null)
      .maybeSingle();

    if (loadError) throw new Error(loadError.message);
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const row = existing as PortfolioPositionRow;
    const nextStatus =
      row.settled_at != null || row.hit != null ? "settled" : "open";

    const { data, error } = await client
      .from("user_portfolio_positions")
      .update({
        status: nextStatus,
        archived_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", owner.owner.userId)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ position: mapPosition(data as PortfolioPositionRow) });
  } catch (err) {
    console.error("[portfolio/positions/:id/restore] POST", err);
    return NextResponse.json({ error: "Failed to restore position" }, { status: 500 });
  }
}
