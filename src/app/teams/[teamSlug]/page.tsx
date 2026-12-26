import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { FeatureLockedPage } from "@/components/billing/FeatureLockedPage";
import { PageShell } from "@/components/layout/PageShell";
import { TeamIdentityClient } from "@/components/glpm/TeamIdentityClient";
import { canUsePageFeature, loadPageEntitlements } from "@/lib/billing/page-access";
import { resolveClubSlugFromDb } from "@/lib/glpm/load-club-slugs";
import { clubTeamPageHref } from "@/lib/glpm/team-slug";
import { tryCreateServiceClient, createServerClient } from "@/lib/supabase";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ teamSlug: string }>;
}): Promise<Metadata> {
  const { teamSlug } = await params;
  const client = tryCreateServiceClient() ?? createServerClient();
  const resolved = await resolveClubSlugFromDb(client, teamSlug);
  return { title: resolved ? resolved.name : "Team" };
}

export default async function TeamClubPage({
  params,
  searchParams,
}: {
  params: Promise<{ teamSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { teamSlug } = await params;
  const sp = await searchParams;
  const entitlements = await loadPageEntitlements();
  if (!canUsePageFeature(entitlements, "allowTeams")) {
    return (
      <FeatureLockedPage
        title="Teams"
        featureTitle="Teams is on Pulse, Edge, and Oracle"
        body="Upgrade to open club pages, team identity, and related season context."
      />
    );
  }
  const client = tryCreateServiceClient() ?? createServerClient();
  const resolved = await resolveClubSlugFromDb(client, teamSlug);
  if (!resolved) notFound();

  if (resolved.numericRedirect || resolved.slug !== teamSlug) {
    const qs = new URLSearchParams();
    const seasonId = typeof sp.seasonId === "string" ? Number(sp.seasonId) : null;
    const competitionId = typeof sp.competitionId === "string" ? Number(sp.competitionId) : null;
    redirect(
      clubTeamPageHref(
        resolved.slug,
        Number.isFinite(seasonId as number) ? seasonId : null,
        Number.isFinite(competitionId as number) ? competitionId : null
      )
    );
  }

  return (
    <PageShell>
      <Suspense fallback={<p className="type-meta">Loading club...</p>}>
        <TeamIdentityClient teamSmId={resolved.smId} teamSlug={resolved.slug} />
      </Suspense>
    </PageShell>
  );
}
