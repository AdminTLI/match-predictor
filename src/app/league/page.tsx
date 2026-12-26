import { Suspense } from "react";
import { FeatureLockedPage } from "@/components/billing/FeatureLockedPage";
import { PageShell } from "@/components/layout/PageShell";
import { canUsePageFeature, loadPageEntitlements } from "@/lib/billing/page-access";
import { PageHero } from "@/components/match-predictor/PageHero";
import { GlpmXgLeaguePicker } from "@/components/glpm/GlpmXgLeaguePicker";
import { GlpmXgTable } from "@/components/glpm/GlpmXgTable";
import { LeagueXgSkeleton } from "@/components/glpm/LeagueXgSkeleton";
import { loadGlpmXgHubPayloadCached } from "@/lib/glpm/xg-hub-load-cached";

export const metadata = {
  title: "League xG - GLPM",
  description:
    "Season expected goals table by league - xGF, xGA, xG Score, and live table position",
};

async function LeagueXgBody({
  seasonId,
  competitionId,
}: {
  seasonId: number | null;
  competitionId: number | null;
}) {
  let payload = null;
  let loadError: string | null = null;
  try {
    payload = await loadGlpmXgHubPayloadCached({
      seasonId,
      competitionId,
    });
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Failed to load league xG";
  }

  if (!payload) {
    return (
      <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 type-body text-amber-900 dark:text-amber-200">
        {loadError ??
          "xG data unavailable. Configure Supabase and ingest a competition season."}
      </p>
    );
  }

  const activeSeasonId =
    payload.season != null ? String(payload.season.smId) : null;
  const activeCompetitionId =
    payload.competition != null ? String(payload.competition.smId) : null;

  return (
    <>
      <div className="mb-8">
        <GlpmXgLeaguePicker
          payload={payload}
          seasonId={activeSeasonId}
          competitionId={activeCompetitionId}
        />
      </div>

      {!payload.competitions.length ? (
        <p className="mb-8 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 type-body text-amber-900 dark:text-amber-200">
          No GLPM competitions ingested yet. Run SportMonks season backfill, then
          refresh match stats.
        </p>
      ) : null}

      {payload.mostlyProxyXg ? (
        <p className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 type-body text-amber-900 dark:text-amber-200">
          Most xG values for this league are shot-based proxies, not provider
          expected goals. Treat rankings as directional.
        </p>
      ) : null}

      <section className="space-y-4">
        <h2 className="type-section-title mb-2">xG Table</h2>
        <GlpmXgTable
          rows={payload.xgTable}
          seasonId={payload.season?.smId ?? null}
        />
      </section>
    </>
  );
}

export default async function LeagueXgPage({
  searchParams,
}: {
  searchParams: Promise<{ seasonId?: string; competitionId?: string }>;
}) {
  const entitlements = await loadPageEntitlements();
  if (!canUsePageFeature(entitlements, "allowXg")) {
    return (
      <FeatureLockedPage
        title="League xG"
        featureTitle="xG is on Pulse, Edge, and Oracle"
        body="Upgrade to open league expected-goals tables and season xG context."
      />
    );
  }

  const sp = await searchParams;
  const seasonId = sp.seasonId ? Number(sp.seasonId) : null;
  const competitionId = sp.competitionId ? Number(sp.competitionId) : null;

  return (
    <PageShell>
      <PageHero
        eyebrow="GLPM · xG"
        title="League xG"
        description="Season expected goals for each club, ranked by xG Score (xGF - xGA). Compare against live table position and actual goal difference."
      />
      <Suspense fallback={<LeagueXgSkeleton />}>
        <LeagueXgBody seasonId={seasonId} competitionId={competitionId} />
      </Suspense>
    </PageShell>
  );
}
