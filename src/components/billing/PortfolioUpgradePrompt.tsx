"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { UpgradePrompt } from "@/components/billing/UpgradePrompt";
import { useBillingMe } from "@/components/billing/useBillingMe";

/**
 * Shown when the server finds no portfolio access. The billing endpoint also
 * syncs with Stripe, so a just-completed upgrade opens the page by itself.
 */
export function PortfolioUpgradePrompt() {
  const router = useRouter();
  const { data } = useBillingMe();
  const nowAllowed = Boolean(
    data &&
      !data.needsPlanSelection &&
      !data.needsPayment &&
      data.features.allowPortfolio
  );

  useEffect(() => {
    if (nowAllowed) router.refresh();
  }, [nowAllowed, router]);

  return (
    <UpgradePrompt
      title="Portfolio is on Oracle"
      body="Upgrade to Oracle to track positions, review P&L, and manage your research portfolio."
    />
  );
}
