import type { Metadata } from "next";
import { Suspense } from "react";
import { UpgradePrompt } from "@/components/billing/UpgradePrompt";
import { PageShell } from "@/components/layout/PageShell";
import { PageHero } from "@/components/match-predictor/PageHero";
import { ValueBoardClient } from "@/components/value-opportunities/ValueBoardClient";
import { ValueBoardSkeleton } from "@/components/value-opportunities/ValueBoardSkeleton";
import { getServerSession } from "@/lib/auth/get-server-session";
import { entitlementsForSession } from "@/lib/billing/session-entitlements";
import { brandPageTitle } from "@/lib/brand";
import { loadValueBoardCached } from "@/lib/value-opportunities/board-load-cached";
import { redactValueBoardPayload } from "@/lib/value-opportunities/redact-board";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: brandPageTitle("Value Board"),
  description:
    "Weekly GLPM model prices vs TOTO snapshots - filters, line movement, and research signals. Not betting advice.",
};

async function ValueBoardData() {
  const session = await getServerSession();
  if (!session) {
    return (
      <UpgradePrompt
        title="Value board is on Oracle"
        body="Upgrade to Oracle to open the weekly Value board, filters, and research signals."
      />
    );
  }
  const entitlements = await entitlementsForSession(session);
  if (
    !entitlements ||
    entitlements.needsPlanSelection ||
    entitlements.needsPayment ||
    !entitlements.features.allowValueBoardFull
  ) {
    return (
      <UpgradePrompt
        title="Value board is on Oracle"
        body="Upgrade to Oracle to open the weekly Value board, filters, and research signals."
      />
    );
  }
  const initial = await loadValueBoardCached({ windowHours: 168, bankroll: 100 });
  return (
    <ValueBoardClient
      initial={redactValueBoardPayload(initial, entitlements.features)}
      features={entitlements.features}
    />
  );
}

export default function ValueBoardPage() {
  return (
    <PageShell>
      <PageHero
        eyebrow="GLPM · Research"
        title="Value Board"
        description="Model probabilities vs latest TOTO prices for upcoming fixtures. Filter by odds, edge, confidence, Kelly, and action. Research only - not betting advice."
      />
      <Suspense fallback={<ValueBoardSkeleton />}>
        <ValueBoardData />
      </Suspense>
    </PageShell>
  );
}
