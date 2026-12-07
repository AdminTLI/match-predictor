import { describe, expect, it } from "vitest";
import {
  aggregateSeasonXgFromMatchStats,
  matchProviderCoverage,
  resolveCalibratedMatchXg,
} from "@/lib/glpm/xg-hub-load";
import { expectedPointsFromXg } from "@/lib/glpm/xg-table";

describe("resolveCalibratedMatchXg", () => {
  it("keeps provider xG unchanged", () => {
    expect(
      resolveCalibratedMatchXg({
        match_sm_id: 1,
        team_sm_id: 10,
        xg: 1.2,
        xg_conceded: 0.8,
        xg_source: "sportmonks",
        payload: { xg_proxy: false },
      })
    ).toBeCloseTo(1.2);
  });

  it("recomputes proxy xG from shot inputs", () => {
    // 0.037*14 + 0.13*6 + 0.17*3 = 1.808
    expect(
      resolveCalibratedMatchXg({
        match_sm_id: 2,
        team_sm_id: 10,
        xg: 3.0,
        xg_conceded: 1.1,
        xg_source: null,
        payload: { xg_proxy: true },
        shots: 14,
        shots_on_target: 6,
        big_chances: 3,
      })
    ).toBeCloseTo(1.808);
  });

  it("scales legacy proxy xG when shot inputs are missing", () => {
    expect(
      resolveCalibratedMatchXg({
        match_sm_id: 2,
        team_sm_id: 10,
        xg: 2.5,
        xg_conceded: 1.1,
        xg_source: null,
        payload: { xg_proxy: true },
      })
    ).toBeCloseTo(1.525);
  });
});

describe("aggregateSeasonXgFromMatchStats", () => {
  it("sums every finished match even when some rows are provider-grade", () => {
    const stats = [
      // Match 1: provider
      {
        match_sm_id: 1,
        team_sm_id: 10,
        xg: 1.2,
        xg_conceded: 0.8,
        xg_source: "sportmonks",
        payload: { xg_proxy: false },
      },
      {
        match_sm_id: 1,
        team_sm_id: 20,
        xg: 0.8,
        xg_conceded: 1.2,
        xg_source: "sportmonks",
        payload: { xg_proxy: false },
      },
      // Match 2: proxy only (legacy stored values; no shot columns → scale)
      {
        match_sm_id: 2,
        team_sm_id: 10,
        xg: 2.5,
        xg_conceded: 1.1,
        xg_source: null,
        payload: { xg_proxy: true },
      },
      {
        match_sm_id: 2,
        team_sm_id: 20,
        xg: 1.1,
        xg_conceded: 2.5,
        xg_source: null,
        payload: { xg_proxy: true },
      },
    ];

    const byTeam = aggregateSeasonXgFromMatchStats(stats);
    const a = byTeam.get(10)!;
    // provider 1.2 + scaled proxy 2.5*0.61
    expect(a.xgf).toBeCloseTo(1.2 + 1.525);
    // provider 0.8 + calibrated opp proxy 1.1*0.61
    expect(a.xga).toBeCloseTo(0.8 + 0.671);
    expect(a.providerN).toBe(1);
    expect(a.proxyN).toBe(1);
    // Match-summed Poisson xPTS from calibrated pairs
    const expectedXpts =
      expectedPointsFromXg(1.2, 0.8) + expectedPointsFromXg(1.525, 0.671);
    expect(a.xpts).toBeCloseTo(expectedXpts);
  });

  it("recomputes proxy season totals from shot columns", () => {
    const stats = [
      {
        match_sm_id: 4,
        team_sm_id: 10,
        xg: 3.0,
        xg_conceded: 1.7,
        xg_source: null,
        payload: { xg_proxy: true },
        shots: 14,
        shots_on_target: 6,
        big_chances: 3,
      },
      {
        match_sm_id: 4,
        team_sm_id: 20,
        xg: 1.7,
        xg_conceded: 3.0,
        xg_source: null,
        payload: { xg_proxy: true },
        shots: 9,
        shots_on_target: 4,
        big_chances: 1,
      },
    ];
    const byTeam = aggregateSeasonXgFromMatchStats(stats);
    expect(byTeam.get(10)!.xgf).toBeCloseTo(1.808);
    expect(byTeam.get(10)!.xga).toBeCloseTo(1.023);
    expect(byTeam.get(20)!.xgf).toBeCloseTo(1.023);
    expect(byTeam.get(20)!.xga).toBeCloseTo(1.808);
  });

  it("falls back to opponent xG when xg_conceded is missing", () => {
    const stats = [
      {
        match_sm_id: 3,
        team_sm_id: 1,
        xg: 1.5,
        xg_conceded: null,
        xg_source: "sportmonks",
        payload: { xg_proxy: false },
      },
      {
        match_sm_id: 3,
        team_sm_id: 2,
        xg: 0.9,
        xg_conceded: null,
        xg_source: "sportmonks",
        payload: { xg_proxy: false },
      },
    ];
    const byTeam = aggregateSeasonXgFromMatchStats(stats);
    expect(byTeam.get(1)!.xga).toBeCloseTo(0.9);
    expect(byTeam.get(2)!.xga).toBeCloseTo(1.5);
  });

  it("scales provider averages when most matches are provider-grade", () => {
    const stats = [];
    for (let i = 1; i <= 7; i += 1) {
      stats.push(
        {
          match_sm_id: i,
          team_sm_id: 10,
          xg: 1.0,
          xg_conceded: 0.5,
          xg_source: "sportmonks",
          payload: { xg_proxy: false },
        },
        {
          match_sm_id: i,
          team_sm_id: 20,
          xg: 0.5,
          xg_conceded: 1.0,
          xg_source: "sportmonks",
          payload: { xg_proxy: false },
        }
      );
    }
    for (let i = 8; i <= 10; i += 1) {
      stats.push(
        {
          match_sm_id: i,
          team_sm_id: 10,
          xg: 3.0,
          xg_conceded: 2.5,
          xg_source: null,
          payload: { xg_proxy: true },
        },
        {
          match_sm_id: i,
          team_sm_id: 20,
          xg: 2.5,
          xg_conceded: 3.0,
          xg_source: null,
          payload: { xg_proxy: true },
        }
      );
    }

    const byTeam = aggregateSeasonXgFromMatchStats(stats);
    const a = byTeam.get(10)!;
    expect(a.providerN).toBe(7);
    expect(a.proxyN).toBe(3);
    // 7/10 >= 0.6 → provider mean scaled to 10 matches
    expect(a.xgf).toBeCloseTo(10);
    expect(a.xga).toBeCloseTo(5);
    const perProvider = expectedPointsFromXg(1.0, 0.5);
    expect(a.xpts).toBeCloseTo(perProvider * 7 * (10 / 7));
  });
});

describe("matchProviderCoverage", () => {
  it("uses match-row share not team share", () => {
    const map = new Map([
      [1, { teamSmId: 1, xgf: 10, xga: 8, xpts: 12, providerN: 1, proxyN: 9 }],
      [2, { teamSmId: 2, xgf: 9, xga: 7, xpts: 11, providerN: 1, proxyN: 9 }],
    ]);
    // Old bug treated this as 100% provider because every team had >=1 provider row.
    expect(matchProviderCoverage(map)).toBeCloseTo(0.1);
  });
});
