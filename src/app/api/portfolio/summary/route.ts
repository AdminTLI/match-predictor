import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import {
  benchmarkWindowRange,
  isBenchmarkWindow,
  parseBenchmarkWindow,
} from "@/lib/benchmark/windows";
import { portfolioServiceClient, type PortfolioPositionRow } from "@/lib/portfolio/db";
import { mapPosition } from "@/lib/portfolio/mappers";
import {
  buildPortfolioSummary,
  filterPortfolioRowsForSettledWindow,
} from "@/lib/portfolio/summary";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = {
  "Cache-Control": "private, no-store",
};

export async function GET(request: NextRequest) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) {
    const denied = owner.response;
    denied.headers.set("Cache-Control", "private, no-store");
    return denied;
  }

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503, headers: PRIVATE_NO_STORE }
    );
  }

  const windowParam = request.nextUrl.searchParams.get("window");
  const useWindow = windowParam != null && windowParam !== "";
  const window = useWindow
    ? isBenchmarkWindow(windowParam)
      ? windowParam
      : parseBenchmarkWindow(windowParam)
    : null;
  const range = window ? benchmarkWindowRange(window) : null;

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
    const summaryRows =
      range != null
        ? filterPortfolioRowsForSettledWindow(rows, {
            settledFromIso: range.fromIso,
            settledToIso: range.toIso,
          })
        : rows;

    return NextResponse.json(
      {
        window: window ?? null,
        from: range?.fromIso ?? null,
        to: range?.toIso ?? null,
        summary: buildPortfolioSummary(summaryRows),
        positions: rows.map(mapPosition),
      },
      { headers: PRIVATE_NO_STORE }
    );
  } catch (err) {
    console.error("[portfolio/summary] GET", err);
    return NextResponse.json(
      { error: "Failed to load summary" },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
