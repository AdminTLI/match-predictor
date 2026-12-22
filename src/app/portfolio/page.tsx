import type { Metadata } from "next";
import { PortfolioAccessGate } from "@/components/billing/PortfolioAccessGate";
import { PageShell } from "@/components/layout/PageShell";
import { PageHero } from "@/components/match-predictor/PageHero";
import { brandPageTitle } from "@/lib/brand";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: brandPageTitle("Portfolio"),
  description:
    "Your followed matches, tracking history, P&L, and bookmaker preferences. Private to your account. BeyondxG does not place bets.",
};

export default function PortfolioPage() {
  return (
    <PageShell>
      <PageHero
        eyebrow="Personal · Private"
        title="Portfolio"
        description="Track the events you follow, edit stakes and bookmakers, and review hit rate and P&L. Only you can see this data. BeyondxG does not place bets."
      />
      <PortfolioAccessGate />
    </PageShell>
  );
}
