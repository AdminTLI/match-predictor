"use client";

import { UpgradePrompt } from "@/components/billing/UpgradePrompt";
import { useBillingMe } from "@/components/billing/useBillingMe";
import { PortfolioDashboardClient } from "@/components/portfolio/PortfolioDashboardClient";

export function PortfolioAccessGate() {
  const { data, loading } = useBillingMe();

  if (loading) {
    return (
      <div className="h-40 animate-pulse rounded-2xl bg-slate-200/60 dark:bg-slate-800/60" />
    );
  }

  if (data && (data.needsPlanSelection || data.needsPayment || !data.features.allowPortfolio)) {
    return (
      <UpgradePrompt
        title="Portfolio is on Oracle"
        body="Upgrade to Oracle to track positions, review P&L, and manage your research portfolio. BeyondxG does not place bets."
      />
    );
  }

  return <PortfolioDashboardClient />;
}
