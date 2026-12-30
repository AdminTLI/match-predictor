import { describe, expect, it } from "vitest";
import {
  scorelineCells,
  singleMatchWinChance,
  twoLegWinChance,
  type MatchRates,
} from "@/lib/nations-league/knockout-odds";

const rates = (homeXg: number, awayXg: number): MatchRates => ({
  homeXg,
  awayXg,
  fifaGap: 0,
  temperature: 1.1,
  grid: { goalOverdispersionK: 0, redCardMatchBaseProb: 0.04 },
});

describe("knockout odds", () => {
  it("is a coin toss between equal teams", () => {
    expect(singleMatchWinChance(rates(1.3, 1.3), { extraTime: true })).toBeCloseTo(0.5, 3);
    expect(singleMatchWinChance(rates(1.3, 1.3), { extraTime: false })).toBeCloseTo(0.5, 3);
    expect(twoLegWinChance(rates(1.3, 1.3), rates(1.3, 1.3))).toBeCloseTo(0.5, 3);
  });

  it("gives both sides chances that add up to one", () => {
    const home = singleMatchWinChance(rates(1.8, 0.9), { extraTime: true });
    const away = singleMatchWinChance(rates(0.9, 1.8), { extraTime: true });
    expect(home + away).toBeCloseTo(1, 3);
    expect(home).toBeGreaterThan(0.6);
  });

  it("rewards the better team more over two legs than one", () => {
    const one = singleMatchWinChance(rates(1.8, 0.9), { extraTime: true });
    const two = twoLegWinChance(rates(1.8, 0.9), rates(0.9, 1.8));
    expect(two).toBeGreaterThan(one);
  });

  it("keeps scoreline chances adding up to one", () => {
    const sum = scorelineCells(rates(1.4, 1.1)).reduce((s, c) => s + c.probability, 0);
    expect(sum).toBeCloseTo(1, 6);
  });
});
