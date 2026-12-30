import { Suspense } from "react";
import type { Metadata } from "next";
import { PortfolioAccessGate } from "@/components/billing/PortfolioAccessGate";
import { PageShell } from "@/components/layout/PageShell";
import { PortfolioHero } from "@/components/portfolio/PortfolioHero";
import { PortfolioSkeleton } from "@/components/portfolio/PortfolioSkeleton";
import { brandPageTitle } from "@/lib/brand";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: brandPageTitle("Portfolio"),
  description:
    "Your followed matches, tracking history, P&L, and bookmaker preferences. Private to your account.",
};

export default function PortfolioPage() {
  return (
    <PageShell>
      <PortfolioHero />
      <Suspense fallback={<PortfolioSkeleton />}>
        <PortfolioAccessGate />
      </Suspense>
    </PageShell>
  );
}
