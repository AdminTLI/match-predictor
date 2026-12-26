import { Suspense } from "react";
import type { Metadata } from "next";
import { FeatureLockedPage } from "@/components/billing/FeatureLockedPage";
import { PageShell } from "@/components/layout/PageShell";
import { TeamsDirectoryClient } from "@/components/glpm/TeamsDirectoryClient";
import { canUsePageFeature, loadPageEntitlements } from "@/lib/billing/page-access";

export const metadata: Metadata = {
  title: "Teams",
};

export default async function TeamsDirectoryPage() {
  const entitlements = await loadPageEntitlements();
  if (!canUsePageFeature(entitlements, "allowTeams")) {
    return (
      <FeatureLockedPage
        title="Teams"
        featureTitle="Teams is on Pulse, Edge, and Oracle"
        body="Upgrade to browse clubs, team identity, and related season context."
      />
    );
  }

  return (
    <PageShell>
      <Suspense fallback={<p className="type-meta">Loading clubs...</p>}>
        <TeamsDirectoryClient />
      </Suspense>
    </PageShell>
  );
}
