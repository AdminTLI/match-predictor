import { describe, expect, it } from "vitest";
import { aggregateCountingStatsFromFixtures, countingStatsFromLineup } from "./player-counting-stats";

describe("countingStatsFromLineup", () => {
  it("reads goals, assists, shots, and key passes", () => {
    expect(
      countingStatsFromLineup([
        { type_id: 52, data: { value: 1 } },
        { type_id: 79, data: { value: 2 } },
        { type_id: 42, data: { value: 4 } },
        { type_id: 117, data: { value: 3 } },
      ])
    ).toEqual({ goals: 1, assists: 2, shots: 4, keyPasses: 3 });
  });

  it("leaves missing stats null rather than zero", () => {
    expect(countingStatsFromLineup([])).toEqual({
      goals: null,
      assists: null,
      shots: null,
      keyPasses: null,
    });
  });
});

describe("aggregateCountingStatsFromFixtures", () => {
  it("sums a player's season totals", () => {
    const totals = aggregateCountingStatsFromFixtures(
      [
        {
          lineups: [
            {
              team_id: 19,
              player_id: 7,
              details: [{ type_id: 52, data: { value: 1 } }],
            },
          ],
        },
        {
          lineups: [
            {
              team_id: 19,
              player_id: 7,
              details: [{ type_id: 52, data: { value: 2 } }],
            },
          ],
        },
      ],
      19
    );
    expect(totals.get(7)?.goals).toBe(3);
  });
});
