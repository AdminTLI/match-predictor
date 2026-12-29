import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { requireBillingFeature } from "@/lib/billing/require-feature";
import { loadBenchmarkCompare } from "@/lib/benchmark/compare";
import { parseBenchmarkWindow } from "@/lib/benchmark/windows";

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
    const compare = await loadBenchmarkCompare({
      userId: owner.owner.userId,
      window,
      plan: owner.owner.plan,
      role: owner.owner.role,
    });
    return NextResponse.json(compare, { headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error("[benchmark/compare] GET", err);
    return NextResponse.json(
      { error: "Failed to load benchmark compare" },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
