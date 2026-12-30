import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { requireBillingFeature } from "@/lib/billing/require-feature";
import { parseBenchmarkWindow } from "@/lib/benchmark/windows";
import { loadPortfolioPerformance } from "@/lib/portfolio/performance";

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

  const gate = await requireBillingFeature(
    owner.owner.userId,
    owner.owner.role,
    "allowPortfolio"
  );
  if (!gate.ok) {
    gate.response.headers.set("Cache-Control", "private, no-store");
    return gate.response;
  }

  const window = parseBenchmarkWindow(
    request.nextUrl.searchParams.get("window")
  );

  try {
    const performance = await loadPortfolioPerformance({
      userId: owner.owner.userId,
      window,
      role: owner.owner.role,
    });
    return NextResponse.json(performance, { headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error("[portfolio/performance] GET", err);
    return NextResponse.json(
      { error: "Failed to load performance" },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
