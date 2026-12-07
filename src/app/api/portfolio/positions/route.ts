import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { portfolioServiceClient, type PortfolioPositionRow } from "@/lib/portfolio/db";
import { mapPosition } from "@/lib/portfolio/mappers";

export const dynamic = "force-dynamic";

const VISIBLE_STATUSES = ["open", "settled", "void", "archived"] as const;

export async function GET(request: NextRequest) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  const statusParam = request.nextUrl.searchParams.get("status");
  const matchSmIdRaw = request.nextUrl.searchParams.get("matchSmId");
  const matchSmId = matchSmIdRaw ? Number(matchSmIdRaw) : null;

  try {
    let q = client
      .from("user_portfolio_positions")
      .select("*")
      .eq("user_id", owner.owner.userId)
      .is("anonymized_at", null)
      .order("kickoff_at", { ascending: false, nullsFirst: false });

    if (statusParam === "active") {
      q = q.in("status", ["open", "settled", "void"]);
    } else if (statusParam && VISIBLE_STATUSES.includes(statusParam as (typeof VISIBLE_STATUSES)[number])) {
      q = q.eq("status", statusParam);
    } else {
      q = q.in("status", ["open", "settled", "void"]);
    }

    if (matchSmId != null && Number.isInteger(matchSmId) && matchSmId > 0) {
      q = q.eq("match_sm_id", matchSmId);
    }

    const { data, error } = await q;
    if (error) throw new Error(error.message);

    return NextResponse.json({
      positions: ((data ?? []) as PortfolioPositionRow[]).map(mapPosition),
    });
  } catch (err) {
    console.error("[portfolio/positions] GET", err);
    return NextResponse.json({ error: "Failed to load positions" }, { status: 500 });
  }
}
