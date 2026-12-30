import originalForecastData from "../../../data/world-cup-2026/original-forecast.json";
import predictionRecordData from "../../../data/world-cup-2026/prediction-record.json";
import { normalizeNationalTeamName } from "@/lib/data/world-cup-2026-teams";
import type { GroupStandingRow } from "@/lib/world-cup/standings";
import {
  loadKnockoutResults,
  type WorldCupPodium,
} from "@/lib/world-cup/tournament-conclusion";
import type { ForecastMatchResult } from "@/lib/world-cup/tournament-simulation";

type KnockoutRound = ForecastMatchResult["round"];

type OriginalForecast = {
  champion: string;
  runner_up: string;
  third_place: string;
  /** Predicted finishing order per group. */
  groups: Record<string, string[]>;
  knockout: Array<{
    match_number: number;
    round: KnockoutRound;
    home_team: string;
    away_team: string;
    winner: string;
  }>;
};

export type RecordedPrediction = {
  match_id: string;
  date: string;
  stage: "group" | "knockout";
  home_team: string;
  away_team: string;
  home_win: number;
  draw: number;
  away_win: number;
  predicted_home: number;
  predicted_away: number;
  home_xg: number;
  away_xg: number;
  home_goals_90: number;
  away_goals_90: number;
  /** Which side went through, knockouts only. */
  advanced: "h" | "a" | null;
};

export function loadOriginalForecast(): OriginalForecast {
  return originalForecastData as unknown as OriginalForecast;
}

export function loadPredictionRecord(): RecordedPrediction[] {
  return (predictionRecordData as unknown as { predictions: RecordedPrediction[] }).predictions;
}

function sameTeam(a: string, b: string): boolean {
  return normalizeNationalTeamName(a) === normalizeNationalTeamName(b);
}

export function getForecastPodium(): WorldCupPodium {
  const f = loadOriginalForecast();
  return { champion: f.champion, runnerUp: f.runner_up, thirdPlace: f.third_place };
}

export function buildOriginalForecastBracket(): ForecastMatchResult[] {
  return loadOriginalForecast().knockout.map((m) => {
    const homeTeam = { teamId: m.home_team, teamName: m.home_team };
    const awayTeam = { teamId: m.away_team, teamName: m.away_team };
    return {
      matchNumber: m.match_number,
      round: m.round,
      date: null,
      kickoffTime: null,
      city: null,
      homeTeam,
      awayTeam,
      homeGoals: 0,
      awayGoals: 0,
      winner: m.winner === m.home_team ? homeTeam : awayTeam,
    };
  });
}

const PROGRESS_ROUNDS: Array<{ round: KnockoutRound; label: string }> = [
  { round: "R32", label: "Round of 32" },
  { round: "R16", label: "Round of 16" },
  { round: "QF", label: "Quarter-finals" },
  { round: "SF", label: "Semi-finals" },
  { round: "F", label: "Final" },
];

export type RoundComparison = {
  round: KnockoutRound;
  label: string;
  places: number;
  /** Teams that reached the round and that we had there. */
  correct: string[];
  /** Teams that reached the round and that we did not have there. */
  missed: string[];
  /** Teams we had there that did not make it. */
  wrong: string[];
};

function teamsInRound(
  matches: Array<{ round: string; home_team: string; away_team: string }>,
  round: string
): string[] {
  return matches.filter((m) => m.round === round).flatMap((m) => [m.home_team, m.away_team]);
}

export function compareRounds(): RoundComparison[] {
  const forecast = loadOriginalForecast().knockout;
  const results = loadKnockoutResults();
  return PROGRESS_ROUNDS.map(({ round, label }) => {
    const predicted = teamsInRound(forecast, round);
    const actual = teamsInRound(results, round);
    const inList = (list: string[], team: string) => list.some((t) => sameTeam(t, team));
    return {
      round,
      label,
      places: actual.length,
      correct: actual.filter((t) => inList(predicted, t)),
      missed: actual.filter((t) => !inList(predicted, t)),
      wrong: predicted.filter((t) => !inList(actual, t)),
    };
  });
}

export type GroupComparison = {
  groupCode: string;
  rows: Array<{ position: number; predicted: string; actual: string; correct: boolean }>;
  winnerCorrect: boolean;
  exactOrder: boolean;
};

export function compareGroups(
  groupMatrix: Record<string, Array<Pick<GroupStandingRow, "teamName">>>,
  groups: Record<string, string[]> = loadOriginalForecast().groups
): GroupComparison[] {
  return Object.keys(groups)
    .sort()
    .filter((code) => groupMatrix[code]?.length === groups[code].length)
    .map((groupCode) => {
      const finalTable = groupMatrix[groupCode].map((r) => r.teamName);
      const rows = groups[groupCode].map((forecastName, i) => {
        // Use the table's spelling so both columns name a team the same way.
        const predicted = finalTable.find((t) => sameTeam(t, forecastName)) ?? forecastName;
        const actual = finalTable[i];
        return { position: i + 1, predicted, actual, correct: predicted === actual };
      });
      return {
        groupCode,
        rows,
        winnerCorrect: rows[0].correct,
        exactOrder: rows.every((r) => r.correct),
      };
    });
}

type Tally = { hits: number; total: number };

export type ModelRecord = {
  matches: number;
  groupMatches: number;
  /** Group games that had a winner: how often it was our favourite. */
  decidedGroupGames: Tally;
  /** Knockout ties: how often our favourite went through. */
  knockoutTies: Tally;
  /** Teams we gave 80% or more, on the 90-minute score. */
  strongFavourites: { total: number; won: number; drew: number; lost: number };
  exactScores: RecordedPrediction[];
  goalsPerMatch: { predicted: number; actual: number };
  /** Average squared error of the win/draw/loss chances; lower is better. */
  brier: number;
  /** The same error when every outcome is given a one in three chance. */
  brierEqualChance: number;
  draws: { predictedShare: number; actualShare: number };
};

const STRONG_FAVOURITE = 0.8;

export function computeModelRecord(
  predictions: RecordedPrediction[] = loadPredictionRecord()
): ModelRecord {
  const group = predictions.filter((p) => p.stage === "group");
  const knockout = predictions.filter((p) => p.stage === "knockout");
  const outcome = (p: RecordedPrediction) => Math.sign(p.home_goals_90 - p.away_goals_90);
  /** 1 when we favoured the home side, -1 for the away side. */
  const favourite = (p: RecordedPrediction) => (p.home_win >= p.away_win ? 1 : -1);
  const mean = (values: number[]) =>
    values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;

  const decided = group.filter((p) => outcome(p) !== 0);
  const strong = predictions.filter((p) => Math.max(p.home_win, p.away_win) >= STRONG_FAVOURITE);

  return {
    matches: predictions.length,
    groupMatches: group.length,
    decidedGroupGames: {
      hits: decided.filter((p) => outcome(p) === favourite(p)).length,
      total: decided.length,
    },
    knockoutTies: {
      hits: knockout.filter((p) => p.advanced === (favourite(p) === 1 ? "h" : "a")).length,
      total: knockout.length,
    },
    strongFavourites: {
      total: strong.length,
      won: strong.filter((p) => outcome(p) === favourite(p)).length,
      drew: strong.filter((p) => outcome(p) === 0).length,
      lost: strong.filter((p) => outcome(p) === -favourite(p)).length,
    },
    exactScores: predictions.filter(
      (p) => p.predicted_home === p.home_goals_90 && p.predicted_away === p.away_goals_90
    ),
    goalsPerMatch: {
      predicted: mean(predictions.map((p) => p.home_xg + p.away_xg)),
      actual: mean(predictions.map((p) => p.home_goals_90 + p.away_goals_90)),
    },
    brier: mean(
      predictions.map((p) => {
        const o = outcome(p);
        return (
          (p.home_win - (o === 1 ? 1 : 0)) ** 2 +
          (p.draw - (o === 0 ? 1 : 0)) ** 2 +
          (p.away_win - (o === -1 ? 1 : 0)) ** 2
        );
      })
    ),
    brierEqualChance: 2 / 3,
    draws: {
      predictedShare: mean(predictions.map((p) => p.draw)),
      actualShare: mean(predictions.map((p) => (outcome(p) === 0 ? 1 : 0))),
    },
  };
}

export type ModelFact = { key: string; value: string; title: string; detail: string };

const percent = (t: Tally) => `${Math.round((t.hits / t.total) * 100)}%`;

function matchupsInBoth(round: KnockoutRound): string[] {
  const pair = (m: { home_team: string; away_team: string }) =>
    [m.home_team, m.away_team].map(normalizeNationalTeamName).sort().join("|");
  const played = new Set(loadKnockoutResults().filter((m) => m.round === round).map(pair));
  return loadOriginalForecast()
    .knockout.filter((m) => m.round === round && played.has(pair(m)))
    .map((m) => `${m.home_team} v ${m.away_team}`);
}

export function buildModelFacts(groups: GroupComparison[]): ModelFact[] {
  const record = computeModelRecord();
  const semis = compareRounds().find((r) => r.round === "SF")!;
  const semiTies = matchupsInBoth("SF");
  const missedWinner = groups.filter((g) => !g.winnerCorrect);
  const exactGroups = groups.filter((g) => g.exactOrder).map((g) => g.groupCode);
  const { strongFavourites: strong, exactScores, goalsPerMatch } = record;
  const showcase = [...exactScores]
    .sort(
      (a, b) =>
        b.home_goals_90 + b.away_goals_90 - (a.home_goals_90 + a.away_goals_90) ||
        Number(b.stage === "knockout") - Number(a.stage === "knockout")
    )
    .slice(0, 4)
    .map((p) => `${p.home_team} ${p.home_goals_90}-${p.away_goals_90} ${p.away_team}`);

  return [
    {
      key: "semi-finalists",
      value: `${semis.correct.length} of ${semis.places}`,
      title: "Semi-finalists in our starting forecast",
      detail: `The forecast also paired them correctly: ${semiTies.join(" and ")}.`,
    },
    {
      key: "group-winners",
      value: `${groups.length - missedWinner.length} of ${groups.length}`,
      title: "Group winners called",
      detail: `${
        missedWinner.length === 1
          ? `Only Group ${missedWinner[0].groupCode} got away. `
          : ""
      }Groups ${exactGroups.slice(0, -1).join(", ")} and ${exactGroups.at(-1)} finished in exactly the order we forecast, first to fourth.`,
    },
    {
      key: "strong-favourites",
      value: `${strong.lost} of ${strong.total}`,
      title: "Strong favourites beaten in 90 minutes",
      detail: `When we gave a team an 80% chance or better, it won ${strong.won} times and drew ${strong.drew}.`,
    },
    {
      key: "decided-group-games",
      value: percent(record.decidedGroupGames),
      title: "Group game winners picked",
      detail: `${record.decidedGroupGames.hits} of the ${record.decidedGroupGames.total} group games that had a winner went to our favourite. The other ${
        record.groupMatches - record.decidedGroupGames.total
      } were draws.`,
    },
    {
      key: "knockout-ties",
      value: percent(record.knockoutTies),
      title: "Knockout ties called",
      detail: `Our favourite went through in ${record.knockoutTies.hits} of ${record.knockoutTies.total} ties, including extra time and penalties.`,
    },
    {
      key: "exact-scores",
      value: String(exactScores.length),
      title: "Exact scores",
      detail: `About 1 match in ${Math.round(record.matches / exactScores.length)}, including ${showcase.join(", ")}.`,
    },
    {
      key: "goals",
      value: `${goalsPerMatch.predicted.toFixed(2)} v ${goalsPerMatch.actual.toFixed(2)}`,
      title: "Goals per match, forecast v actual",
      detail: `Across ${record.matches} matches, our goal forecast was within ${(
        Math.ceil(Math.abs(goalsPerMatch.predicted - goalsPerMatch.actual) * 10) / 10
      ).toFixed(1)} goals a game of what happened in 90 minutes.`,
    },
    {
      key: "brier",
      value: `${Math.round((1 - record.brier / record.brierEqualChance) * 100)}%`,
      title: "Less error than an even guess",
      detail: `Our win, draw and loss chances scored ${record.brier.toFixed(3)} on the Brier scale, where lower is better. Giving each result a one in three chance scores ${record.brierEqualChance.toFixed(3)}.`,
    },
  ];
}
