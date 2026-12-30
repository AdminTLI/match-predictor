import { FeatureLockedPage } from "@/components/billing/FeatureLockedPage";
import { PageShell } from "@/components/layout/PageShell";
import { canUsePageFeature, loadPageEntitlements } from "@/lib/billing/page-access";
import { PageHero } from "@/components/match-predictor/PageHero";
import { LeaguePhaseForecast } from "@/components/nations-league/LeaguePhaseForecast";
import { NlGroupMatrixGrid } from "@/components/nations-league/NlGroupMatrixGrid";
import { NlFinalsSection } from "@/components/nations-league/NlFinalsSection";
import {
  NlUpcomingFixturesRail,
  type NlUpcomingFixture,
} from "@/components/nations-league/NlUpcomingFixturesRail";
import { RecentResultsSection } from "@/components/world-cup/RecentResultsSection";
import { loadTournamentMatchData } from "@/lib/world-cup/load-tournament-match-data";
import { buildTournamentMatchView } from "@/lib/world-cup/tournament-match-view";
import { loadNationsLeagueHubPageCached } from "@/lib/nations-league/hub-load-cached";
import { parseHubPrediction, type HubCardPrediction } from "@/lib/world-cup/hub-prediction";
import type { NationsLeagueHubPayload } from "@/lib/nations-league/hub-load";
import { knockoutVenue, knockoutWeather } from "@/lib/nations-league/match-conditions";
import { compareNlGroups, isLeaguePhaseComplete } from "@/lib/nations-league/league-phase-recap";
import {
  formatNlKickoff,
  nlKickoffUtcIso,
  resolveNlKickoffUtcMs,
  resolveNlMatchPhase,
} from "@/lib/nations-league/nl-match-phase";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Nations League 2026/27 - Hub",
  description:
    "Final group tables, results and match predictions for the UEFA Nations League 2026/27",
};

/** Kickoff to final whistle, with room for extra time and penalties. */
const MATCH_WINDOW_MS = 3 * 60 * 60 * 1000;

type ResultRow = NationsLeagueHubPayload["recent"][number];

/** Newest round first, matching the order results arrive in. */
function groupByRound(results: ResultRow[]): Array<{ round: string; matches: ResultRow[] }> {
  const rounds = new Map<string, ResultRow[]>();
  for (const m of results) {
    const round = m.round ?? "Other results";
    rounds.set(round, [...(rounds.get(round) ?? []), m]);
  }
  return [...rounds].map(([round, matches]) => ({ round, matches }));
}

function toCardPrediction(p: HubCardPrediction | null): NlUpcomingFixture["prediction"] {
  if (!p) return null;
  const { snapshot } = p;
  const homeXg = Number(snapshot.display_home_xg ?? snapshot.lambda ?? snapshot.home_xg);
  const awayXg = Number(snapshot.display_away_xg ?? snapshot.mu ?? snapshot.away_xg);
  const bttsYes = Number(snapshot.btts_pct) / 100;
  if (![homeXg, awayXg, bttsYes, p.over_2_5_pct].every(Number.isFinite)) return null;
  return {
    homeWin: p.home_win_pct,
    draw: p.draw_pct,
    awayWin: p.away_win_pct,
    homeXg,
    awayXg,
    over25: p.over_2_5_pct,
    bttsYes,
  };
}

export default async function NationsLeagueHubPage() {
  const entitlements = await loadPageEntitlements();
  if (!canUsePageFeature(entitlements, "allowTournaments")) {
    return (
      <FeatureLockedPage
        title="Nations League"
        featureTitle="Tournaments are on Pulse, Edge, and Oracle"
        body="Upgrade to open Nations League tables, predictions, and tournament value views."
      />
    );
  }

  const payload = await loadNationsLeagueHubPageCached();

  if (!payload) {
    return (
      <PageShell narrow>
        <PageHero
          eyebrow="UEFA Nations League 2026/27"
          title="Nations League"
          description="The tables and predictions are not available right now. Please try again in a few minutes."
        />
      </PageShell>
    );
  }

  const matchData = await loadTournamentMatchData(
    "nations-league",
    payload.recent.map((m) => m.id)
  );
  const matchView = (m: ResultRow) => {
    const data = matchData[m.id];
    if (!data || m.home_goals == null || m.away_goals == null) return null;
    return buildTournamentMatchView({
      homeTeamId: m.home_team_id,
      homeName: m.home_team_name,
      awayName: m.away_team_name,
      homeGoals: m.home_goals,
      awayGoals: m.away_goals,
      venue: m.venue_city,
      competition: payload.competition,
      roundLabel: [m.round, m.group_code ? `Group ${m.group_code}` : null]
        .filter(Boolean)
        .join(", "),
      ...data,
    });
  };

  const now = new Date();
  // A game that ended without a score coming in is no longer upcoming.
  const isAwaitingResult = (m: { date: string | null; time?: string | null }) => {
    const kickoff = resolveNlKickoffUtcMs(m);
    return kickoff != null && now.getTime() > kickoff + MATCH_WINDOW_MS;
  };
  const awaitingResult = payload.upcoming.filter(isAwaitingResult);
  const leaguePhaseComplete = isLeaguePhaseComplete(payload.groupMatrix);
  const resultRounds = groupByRound(payload.recent);

  // Finals games with no confirmed teams have no card; they are listed in the finals section.
  const isTeamsUndecided = (m: { id: string; prediction?: unknown }) =>
    m.id.startsWith("nl-finals-") && !m.prediction;
  const finalsFixtures = [...payload.upcoming, ...payload.recent]
    .filter((m) => m.id.startsWith("nl-finals-"))
    .map((m) => ({
      id: m.id,
      homeName: m.home_team_name,
      awayName: m.away_team_name,
      homeGoals: m.home_goals,
      awayGoals: m.away_goals,
    }));

  const upcomingFixtures: NlUpcomingFixture[] = await Promise.all(
    payload.upcoming
      .filter((m) => !isAwaitingResult(m) && !isTeamsUndecided(m))
      .map(async (m) => {
        const phase = resolveNlMatchPhase({
          status: m.status,
          homeGoals: m.home_goals,
          awayGoals: m.away_goals,
          date: m.date,
          time: m.time,
        });
        const kickoffAt = m.time ? nlKickoffUtcIso({ date: m.date, time: m.time }) : null;
        const venue = knockoutVenue(m.id);
        return {
          id: m.id,
          homeName: m.home_team_name,
          awayName: m.away_team_name,
          date: m.date,
          kickoffAt,
          venue: venue ? `${venue.stadium}, ${venue.city}` : (m.venue_city ?? "Stadium TBC"),
          weather: await knockoutWeather(m.id, kickoffAt),
          prediction: toCardPrediction(
            parseHubPrediction(m.prediction as Record<string, unknown> | null, phase)
          ),
          card: {
            badge: phase === "live" ? "In play" : (m.round ?? "Upcoming"),
            compareHref: m.predictorUrl,
            kickoffLabel: formatNlKickoff({ date: m.date, time: m.time }),
          },
        };
      })
  );

  return (
    <PageShell>
      <PageHero
        eyebrow="UEFA Nations League 2026/27"
        title="Nations League"
        description={
          leaguePhaseComplete
            ? "The league phase is over. See how our forecast compared, and our predictions for the March quarter-finals and play-offs."
            : "Group tables, results and match predictions for all four leagues."
        }
      />

      <section className="mb-10">
        <h2 className="type-section-title mb-1">Upcoming</h2>
        {upcomingFixtures.length > 0 ? (
          <>
            <p className="type-body-muted mb-4 max-w-2xl">
              Predictions cover each leg over 90 minutes, not who wins the tie. They update as new
              results come in, until kickoff.
            </p>
            <NlUpcomingFixturesRail fixtures={upcomingFixtures} />
          </>
        ) : (
          <p className="type-body-muted">No games with confirmed teams right now.</p>
        )}
      </section>

      <NlFinalsSection fixtures={finalsFixtures} />

      {awaitingResult.length > 0 ? (
        <section className="mb-10">
          <h2 className="type-section-title mb-3">Waiting for the final score</h2>
          <ul className="space-y-1 text-sm text-foreground">
            {awaitingResult.map((m) => (
              <li key={m.id}>
                {m.home_team_name} v {m.away_team_name}{" "}
                <span className="text-muted">({m.date})</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {leaguePhaseComplete ? (
        <section className="mb-10">
          <h2 className="type-section-title mb-1">Our forecast vs what happened</h2>
          <p className="type-body-muted mb-4 max-w-2xl">
            How our model expected each group to finish before the first game, next to the final
            order. A green tick marks a team in the right place. We did not publish group forecasts
            in September, so this was rebuilt with the model and data from 23 September.
          </p>
          <LeaguePhaseForecast groups={compareNlGroups(payload.groupMatrix)} />
        </section>
      ) : null}

      <section className="mb-10">
        <h2 className="type-section-title mb-3">
          {leaguePhaseComplete ? "Final group tables" : "Group tables"}
        </h2>
        <NlGroupMatrixGrid groupMatrix={payload.groupMatrix} showOutcomes={leaguePhaseComplete} />
      </section>

      {resultRounds.length > 0 ? (
        <section>
          <h2 className="type-section-title mb-1">Results</h2>
          <p className="type-body-muted mb-4 max-w-2xl">
            Tap a result for scorers, match stats and how our prediction did.
          </p>
          <div className="space-y-3">
            {resultRounds.map(({ round, matches }, i) => (
              <details key={round} open={i === 0}>
                <summary className="cursor-pointer py-2 text-sm font-semibold text-foreground">
                  {round} <span className="font-normal text-muted">({matches.length} games)</span>
                </summary>
                <div className="mt-2">
                  <RecentResultsSection
                    matches={matches.map((m) => ({
                      matchId: m.id,
                      homeName: m.home_team_name,
                      awayName: m.away_team_name,
                      homeGoals: m.home_goals,
                      awayGoals: m.away_goals,
                      date: m.date,
                      groupCode: m.group_code,
                      view: matchView(m),
                    }))}
                  />
                </div>
              </details>
            ))}
          </div>
        </section>
      ) : null}

      <p className="type-meta mt-8">
        Updated {new Date(payload.updatedAt).toLocaleString()} · {payload.competition}
      </p>
    </PageShell>
  );
}
