import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { FeatureLockedPage } from "@/components/billing/FeatureLockedPage";
import { PageShell } from "@/components/layout/PageShell";
import { TeamIdentityClient } from "@/components/glpm/TeamIdentityClient";
import { canUsePageFeature, loadPageEntitlements } from "@/lib/billing/page-access";
import { resolveClubSlugFromDb } from "@/lib/glpm/load-club-slugs";
import { loadTeamIdentityCached } from "@/lib/glpm/team-identity";
import { clubTeamPageHref } from "@/lib/glpm/team-slug";
import { requireServiceClient } from "@/lib/supabase";

/** Shared by the metadata and the page so the slug is resolved once per request. */
const resolveClub = cache((teamSlug: string) =>
  resolveClubSlugFromDb(requireServiceClient(), teamSlug)
);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ teamSlug: string }>;
}): Promise<Metadata> {
  const { teamSlug } = await params;
  const resolved = await resolveClub(teamSlug);
  return { title: resolved ? resolved.name : "Team" };
}

async function ClubData({ teamSmId, teamSlug }: { teamSmId: number; teamSlug: string }) {
  // On failure the client retries through the API and shows the error.
  const initial = await loadTeamIdentityCached({ teamSmId }).catch((err) => {
    console.error("[teams] club load failed", err);
    return null;
  });
  return (
    <TeamIdentityClient
      key={teamSmId}
      teamSmId={teamSmId}
      teamSlug={teamSlug}
      initial={initial}
    />
  );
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
  const resolved = await resolveClub(teamSlug);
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
        <ClubData teamSmId={resolved.smId} teamSlug={resolved.slug} />
      </Suspense>
    </PageShell>
  );
}
