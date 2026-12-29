import type { Metadata } from "next";
import { BillingHubClient } from "@/components/billing/BillingHubClient";
import { PageShell } from "@/components/layout/PageShell";
import { PageHero } from "@/components/match-predictor/PageHero";
import { brandPageTitle } from "@/lib/brand";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: brandPageTitle("Billing"),
  description:
    "Manage your BeyondxG plan, free trial, payment method, and invoices.",
};

export default function BillingPage() {
  return (
    <PageShell>
      <PageHero
        eyebrow="Account"
        title="Billing"
        description="See your trial or plan, choose a subscription, cancel, and manage payment methods or invoices."
      />
      <BillingHubClient />
    </PageShell>
  );
}
