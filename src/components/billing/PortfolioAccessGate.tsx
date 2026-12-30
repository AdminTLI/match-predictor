import { PortfolioUpgradePrompt } from "@/components/billing/PortfolioUpgradePrompt";
import {
  PortfolioDashboardClient,
  type PortfolioInitialData,
} from "@/components/portfolio/PortfolioDashboardClient";
import { getServerSession } from "@/lib/auth/get-server-session";
import type { SessionPayload } from "@/lib/auth/session";
import { DEFAULT_BENCHMARK_WINDOW } from "@/lib/benchmark/windows";
import { canUsePageFeature, loadPageEntitlements } from "@/lib/billing/page-access";
import type { UserEntitlements } from "@/lib/billing/types";
import { lookupAccountByUsername } from "@/lib/legal/acceptance";
import { loadPortfolioSummary } from "@/lib/portfolio/load-summary";
import { loadPortfolioPerformance } from "@/lib/portfolio/performance";

/** Null means the dashboard loads through the API instead, which reports errors. */
async function loadInitialData(
  session: SessionPayload,
  entitlements: UserEntitlements
): Promise<PortfolioInitialData | null> {
  try {
    // Admin entitlements carry the username rather than the account id.
    const userId =
      session.role === "admin"
        ? (await lookupAccountByUsername(session.sub))?.id
        : entitlements.userId;
    if (!userId) return null;

    const [summary, performance] = await Promise.all([
      loadPortfolioSummary(userId),
      loadPortfolioPerformance({
        userId,
        window: DEFAULT_BENCHMARK_WINDOW,
        role: session.role,
        includeValuePicks: false,
      }),
    ]);
    return { summary, performance };
  } catch (err) {
    console.error("[portfolio] initial load failed", err);
    return null;
  }
}

export async function PortfolioAccessGate() {
  const [session, entitlements] = await Promise.all([
    getServerSession(),
    loadPageEntitlements(),
  ]);

  if (entitlements && !canUsePageFeature(entitlements, "allowPortfolio")) {
    return <PortfolioUpgradePrompt />;
  }

  const initial =
    session && entitlements ? await loadInitialData(session, entitlements) : null;
  return <PortfolioDashboardClient initial={initial} />;
}
