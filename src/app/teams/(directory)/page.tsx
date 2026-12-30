import type { Metadata } from "next";
import { FeatureLockedPage } from "@/components/billing/FeatureLockedPage";
import { PageShell } from "@/components/layout/PageShell";
import { TeamsDirectoryClient } from "@/components/glpm/TeamsDirectoryClient";
import { canUsePageFeature, loadPageEntitlements } from "@/lib/billing/page-access";
import { loadTeamsDirectoryCached } from "@/lib/glpm/teams-directory";

export const metadata: Metadata = {
  title: "Teams",
};

export default async function TeamsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { competitionId } = await searchParams;
  const [entitlements, directory] = await Promise.all([
    loadPageEntitlements(),
    loadTeamsDirectoryCached(
      typeof competitionId === "string" ? Number(competitionId) : null
    ).catch((err) => {
      console.error("[teams] directory load failed", err);
      return null;
    }),
  ]);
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
      {directory ? (
        <TeamsDirectoryClient data={directory} />
      ) : (
        <p className="text-sm text-rose-600">Unable to load teams</p>
      )}
    </PageShell>
  );
}
