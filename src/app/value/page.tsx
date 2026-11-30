import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { PageHero } from "@/components/match-predictor/PageHero";
import { ValueBoardClient } from "@/components/value-opportunities/ValueBoardClient";
import { brandPageTitle } from "@/lib/brand";
import { loadValueBoard } from "@/lib/value-opportunities/board-load";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: brandPageTitle("Value board"),
  description:
    "Weekly GLPM model prices vs TOTO snapshots - filters, line movement, and research signals. Not betting advice.",
};

export default async function ValueBoardPage() {
  const initial = await loadValueBoard({ windowHours: 168, bankroll: 100 });

  return (
    <PageShell>
      <PageHero
        eyebrow="GLPM · Research"
        title="Value board"
        description="Model probabilities vs latest TOTO prices for upcoming fixtures. Filter by odds, edge, confidence, Kelly, and action. Research only - not betting advice."
      />
      <ValueBoardClient initial={initial} />
    </PageShell>
  );
}
