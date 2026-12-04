import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/layout/PageShell";
import { PageHero } from "@/components/match-predictor/PageHero";
import { ValueBoardClient } from "@/components/value-opportunities/ValueBoardClient";
import { ValueBoardSkeleton } from "@/components/value-opportunities/ValueBoardSkeleton";
import { brandPageTitle } from "@/lib/brand";
import { loadValueBoardCached } from "@/lib/value-opportunities/board-load-cached";

export const runtime = "nodejs";
export const revalidate = 60;

export const metadata: Metadata = {
  title: brandPageTitle("Value board"),
  description:
    "Weekly GLPM model prices vs TOTO snapshots - filters, line movement, and research signals. Not betting advice.",
};

async function ValueBoardData() {
  const initial = await loadValueBoardCached({ windowHours: 168, bankroll: 100 });
  return <ValueBoardClient initial={initial} />;
}

export default function ValueBoardPage() {
  return (
    <PageShell>
      <PageHero
        eyebrow="GLPM · Research"
        title="Value board"
        description="Model probabilities vs latest TOTO prices for upcoming fixtures. Filter by odds, edge, confidence, Kelly, and action. Research only - not betting advice."
      />
      <Suspense fallback={<ValueBoardSkeleton />}>
        <ValueBoardData />
      </Suspense>
    </PageShell>
  );
}
