import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { portfolioServiceClient, type BetSlipItemRow } from "@/lib/portfolio/db";
import { mapSlipItem } from "@/lib/portfolio/mappers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  try {
    const { data, error } = await client
      .from("user_bet_slip_items")
      .select("*")
      .eq("user_id", owner.owner.userId)
      .order("updated_at", { ascending: false });

    if (error) throw new Error(error.message);
    return NextResponse.json({
      items: ((data ?? []) as BetSlipItemRow[]).map(mapSlipItem),
    });
  } catch (err) {
    console.error("[portfolio/slip] GET", err);
    return NextResponse.json({ error: "Failed to load slip" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  try {
    const { error } = await client
      .from("user_bet_slip_items")
      .delete()
      .eq("user_id", owner.owner.userId);

    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[portfolio/slip] DELETE", err);
    return NextResponse.json({ error: "Failed to clear slip" }, { status: 500 });
  }
}
