import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { PageHero } from "@/components/match-predictor/PageHero";
import { PortfolioDashboardClient } from "@/components/portfolio/PortfolioDashboardClient";
import { brandPageTitle } from "@/lib/brand";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: brandPageTitle("Portfolio"),
  description:
    "Your followed matches, bet slip history, P&L, and bookmaker preferences. Private to your account.",
};

export default function PortfolioPage() {
  return (
    <PageShell>
      <PageHero
        eyebrow="Personal · Private"
        title="Portfolio"
        description="Track the events you follow, edit stakes and bookmakers, and review hit rate and P&L. Only you can see this data."
      />
      <PortfolioDashboardClient />
    </PageShell>
  );
}
