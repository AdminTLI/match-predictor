import { resolveInternationalScoreCorrelation } from "@/lib/world-cup/international-strength";
import {
  attenuateRhoForExpectedGoalGap,
  buildGuardedScoreMatrixWithMixture,
  type ScoreGridOptions,
} from "@/lib/world-cup/score-grid";

/** What the match model needs to price one game. */
export type MatchRates = {
  homeXg: number;
  awayXg: number;
  /** Home minus away FIFA points. */
  fifaGap: number;
  /** Same sharpening the published home / draw / away chances use. */
  temperature: number;
  grid: ScoreGridOptions;
};

type Cell = { home: number; away: number; probability: number };

const EXTRA_TIME_SHARE = 30 / 90;
const SHOOTOUT_CHANCE = 0.5;

const outcomeOf = (c: { home: number; away: number }) => Math.sign(c.home - c.away);

/** Scoreline chances over 90 minutes, scaled to match the published home / draw / away chances. */
export function scorelineCells(rates: MatchRates): Cell[] {
  const { homeXg, awayXg } = rates;
  const rho = attenuateRhoForExpectedGoalGap(
    resolveInternationalScoreCorrelation(homeXg, awayXg, rates.fifaGap),
    homeXg,
    awayXg
  );
  const { cells } = buildGuardedScoreMatrixWithMixture(homeXg, awayXg, rho, false, rates.grid);
  const raw = new Map<number, number>();
  for (const c of cells) raw.set(outcomeOf(c), (raw.get(outcomeOf(c)) ?? 0) + c.probability);
  const total = [...raw.values()].reduce((sum, p) => sum + p, 0);
  const sharpened = new Map(
    [...raw].map(([outcome, p]) => [outcome, Math.pow(p / total, rates.temperature)])
  );
  const sharpenedTotal = [...sharpened.values()].reduce((sum, p) => sum + p, 0);
  return cells.map((c) => {
    const o = outcomeOf(c);
    return { ...c, probability: (c.probability / raw.get(o)!) * (sharpened.get(o)! / sharpenedTotal) };
  });
}

function chanceOf(cells: Cell[], outcome: number): number {
  return cells.reduce((sum, c) => (outcomeOf(c) === outcome ? sum + c.probability : sum), 0);
}

/** Home side's chance once the game or tie is level, with extra time and then penalties. */
function extraTimeWinChance(rates: MatchRates): number {
  const cells = scorelineCells({
    ...rates,
    homeXg: rates.homeXg * EXTRA_TIME_SHARE,
    awayXg: rates.awayXg * EXTRA_TIME_SHARE,
    temperature: 1,
  });
  return chanceOf(cells, 1) + chanceOf(cells, 0) * SHOOTOUT_CHANCE;
}

/** Home side's chance of winning a one-off knockout game. */
export function singleMatchWinChance(rates: MatchRates, options: { extraTime: boolean }): number {
  const cells = scorelineCells(rates);
  const ifLevel = options.extraTime ? extraTimeWinChance(rates) : SHOOTOUT_CHANCE;
  return chanceOf(cells, 1) + chanceOf(cells, 0) * ifLevel;
}

/** Chance that the team at home in the first leg goes through. */
export function twoLegWinChance(firstLeg: MatchRates, secondLeg: MatchRates): number {
  const first = scorelineCells(firstLeg);
  const second = scorelineCells(secondLeg);
  let ahead = 0;
  let level = 0;
  for (const a of first) {
    for (const b of second) {
      const margin = a.home + b.away - (a.away + b.home);
      const p = a.probability * b.probability;
      if (margin > 0) ahead += p;
      else if (margin === 0) level += p;
    }
  }
  // Extra time is played at the end of the second leg, so the other team is at home for it.
  return ahead + level * (1 - extraTimeWinChance(secondLeg));
}
