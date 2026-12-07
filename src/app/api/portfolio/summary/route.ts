import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { portfolioServiceClient, type PortfolioPositionRow } from "@/lib/portfolio/db";
import { mapPosition } from "@/lib/portfolio/mappers";
import { buildPortfolioSummary } from "@/lib/portfolio/summary";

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
      .from("user_portfolio_positions")
      .select("*")
      .eq("user_id", owner.owner.userId)
      .is("anonymized_at", null)
      .in("status", ["open", "settled", "void", "archived"])
      .order("kickoff_at", { ascending: false, nullsFirst: false });

    if (error) throw new Error(error.message);
    const rows = (data ?? []) as PortfolioPositionRow[];
    return NextResponse.json({
      summary: buildPortfolioSummary(rows),
      positions: rows.map(mapPosition),
    });
  } catch (err) {
    console.error("[portfolio/summary] GET", err);
    return NextResponse.json({ error: "Failed to load summary" }, { status: 500 });
  }
}
