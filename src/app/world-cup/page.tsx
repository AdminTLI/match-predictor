import Link from "next/link";
import { FeatureLockedPage } from "@/components/billing/FeatureLockedPage";
import { PageShell } from "@/components/layout/PageShell";
import { canUsePageFeature, loadPageEntitlements } from "@/lib/billing/page-access";
import { PageHero } from "@/components/match-predictor/PageHero";
import { GroupMatrixGrid } from "@/components/world-cup/GroupMatrixGrid";
import { RecentResultsSection } from "@/components/world-cup/RecentResultsSection";
import { ForecastComparison, ModelFactsGrid } from "@/components/world-cup/TournamentRecap";
import { WorldCupSectionHelp } from "@/components/world-cup/WorldCupSectionHelp";
import { WorldCupRefreshButton } from "@/components/world-cup/WorldCupRefreshButton";
import { loadWorldCupHubPayload } from "@/lib/world-cup/hub-load";
import { loadTournamentMatchData } from "@/lib/world-cup/load-tournament-match-data";
import { buildTournamentMatchView } from "@/lib/world-cup/tournament-match-view";
import {
  getWorldCupPodium,
  knockoutResultFor,
  knockoutResultNote,
  knockoutRoundLabel,
} from "@/lib/world-cup/tournament-conclusion";
import { buildModelFacts, compareGroups, computeModelRecord } from "@/lib/world-cup/tournament-recap";

/** Always render with fresh hub payload (knockout scores patch on each request). */
export const dynamic = "force-dynamic";

export const metadata = {
  title: "World Cup 2026 - Hub",
  description: "FIFA World Cup 2026 final results, and how our forecast compared",
};

export default async function WorldCupHubPage() {
  const entitlements = await loadPageEntitlements();
  if (!canUsePageFeature(entitlements, "allowTournaments")) {
    return (
      <FeatureLockedPage
        title="World Cup"
        featureTitle="Tournaments are on Pulse, Edge, and Oracle"
        body="Upgrade to open World Cup tables, predictions, and tournament value views."
      />
    );
  }

  const payload = await loadWorldCupHubPayload();

  if (!payload) {
    return (
      <PageShell narrow>
        <PageHero
          eyebrow="FIFA World Cup 2026"
          title="World Cup hub"
          description="Hub data has not been computed yet. Use Refresh hub data after importing match files, or wait for the daily sync at 18:00 Amsterdam time."
        />
        <WorldCupRefreshButton />
      </PageShell>
    );
  }

  const thirdPlaceByTeamId = new Map(
    payload.thirdPlaceRanking.map((r) => [
      r.teamId,
      { teamId: r.teamId, wildcard_rank: r.wildcard_rank, will_advance: r.will_advance },
    ])
  );

  const matchData = await loadTournamentMatchData(
    "world-cup",
    payload.recent.map((m) => m.id)
  );
  const matchView = (m: (typeof payload.recent)[number]) => {
    const data = matchData[m.id];
    if (!data || m.home_goals == null || m.away_goals == null) return null;
    const knockout = knockoutResultFor(m.id);
    return buildTournamentMatchView({
      homeTeamId: m.home_team_id,
      homeName: m.home_team_name,
      awayName: m.away_team_name,
      homeGoals: m.home_goals,
      awayGoals: m.away_goals,
      venue: m.venue_city,
      competition: "FIFA World Cup 2026",
      roundLabel: knockoutRoundLabel(m.id) ?? (m.group_code ? `Group ${m.group_code}` : "Group stage"),
      decidedBy: knockout?.decidedBy,
      score90: knockout?.score90,
      ...data,
    });
  };

  const podium = getWorldCupPodium();
  const groups = compareGroups(payload.groupMatrix);

  return (
    <PageShell>
      <PageHero
        eyebrow="FIFA World Cup 2026 · Final results"
        title={podium ? `${podium.champion} are world champions` : "World Cup 2026"}
        description={
          podium
            ? `${podium.champion} beat ${podium.runnerUp} ${podium.finalScore} in the final, and ${podium.thirdPlace} finished third. See how our forecast held up, then look back at the results.`
            : undefined
        }
      />

      {podium ? (
        <section className="mb-10">
          <h2 className="type-section-title mb-1">Our forecast vs what happened</h2>
          <p className="type-body-muted mb-4 max-w-2xl">
            What our model expected before the tournament started, next to the real outcome. A green
            tick marks what we got right.
          </p>
          <ForecastComparison podium={podium} groups={groups} />
        </section>
      ) : null}

      <section className="mb-10">
        <h2 className="type-section-title mb-1">How accurate was the model?</h2>
        <p className="type-body-muted mb-4 max-w-2xl">
          The first two figures come from our starting forecast. The rest cover the{" "}
          {computeModelRecord().matches} matches where we saved a prediction before kickoff. Scores are after 90 minutes.
        </p>
        <ModelFactsGrid facts={buildModelFacts(groups)} />
      </section>

      {payload.recent.length > 0 && (
        <section className="mb-10">
          <h2 className="type-section-title mb-3">Final results</h2>
          <WorldCupSectionHelp title="Match stats">
            <p>
              Tap a result for scorers, match stats and how our prediction did.
            </p>
          </WorldCupSectionHelp>
          <RecentResultsSection
            matches={payload.recent.map((m) => ({
              matchId: m.id,
              homeName: m.home_team_name,
              awayName: m.away_team_name,
              homeGoals: m.home_goals,
              awayGoals: m.away_goals,
              date: m.date,
              groupCode: m.group_code,
              roundLabel: knockoutRoundLabel(m.id),
              resultNote: knockoutResultNote(m.id),
              view: matchView(m),
            }))}
          />
        </section>
      )}

      <section>
        <h2 className="type-section-title mb-3">Final group tables</h2>
        <GroupMatrixGrid
          groupMatrix={payload.groupMatrix}
          thirdPlaceByTeamId={thirdPlaceByTeamId}
        />
      </section>

      <p className="type-meta mt-8 text-center">
        <Link href="/sources" className="underline">
          Data sources & disclaimer
        </Link>
      </p>
    </PageShell>
  );
}
