import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/layout/PageShell";
import { PageHero } from "@/components/match-predictor/PageHero";
import { ValueBoardClient } from "@/components/value-opportunities/ValueBoardClient";
import { ValueBoardSkeleton } from "@/components/value-opportunities/ValueBoardSkeleton";
import { getServerSession } from "@/lib/auth/get-server-session";
import { entitlementsForSession } from "@/lib/billing/session-entitlements";
import { featuresForTest } from "@/lib/billing/entitlements-pure";
import { brandPageTitle } from "@/lib/brand";
import { loadValueBoardCached } from "@/lib/value-opportunities/board-load-cached";
import {
  emptyValueBoardPayload,
  redactValueBoardPayload,
} from "@/lib/value-opportunities/redact-board";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: brandPageTitle("Value Board"),
  description:
    "Weekly GLPM model prices vs TOTO snapshots - filters, line movement, and research signals. Not betting advice.",
};

async function ValueBoardData() {
  const session = await getServerSession();
  const lockedFeatures = featuresForTest("free");
  if (!session) {
    return (
      <ValueBoardClient
        initial={emptyValueBoardPayload()}
        features={lockedFeatures}
      />
    );
  }
  const entitlements = await entitlementsForSession(session);
  if (!entitlements || entitlements.needsPlanSelection) {
    return (
      <ValueBoardClient
        initial={emptyValueBoardPayload()}
        features={lockedFeatures}
      />
    );
  }
  const initial = await loadValueBoardCached({ windowHours: 168, bankroll: 100 });
  const features =
    entitlements.effectiveTier === "free" ? featuresForTest("pulse") : entitlements.features;
  return (
    <ValueBoardClient
      initial={redactValueBoardPayload(initial, features)}
      features={features}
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
