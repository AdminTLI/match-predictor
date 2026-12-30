import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { isBenchmarkWindow, parseBenchmarkWindow } from "@/lib/benchmark/windows";
import { portfolioServiceClient } from "@/lib/portfolio/db";
import { loadPortfolioSummary } from "@/lib/portfolio/load-summary";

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

  if (!portfolioServiceClient()) {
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

  try {
    return NextResponse.json(await loadPortfolioSummary(owner.owner.userId, window), {
      headers: PRIVATE_NO_STORE,
    });
  } catch (err) {
    console.error("[portfolio/summary] GET", err);
    return NextResponse.json(
      { error: "Failed to load summary" },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
