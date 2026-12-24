import { describe, expect, it } from "vitest";
import {
  isGoalkeeperLineup,
  mapSportmonksGkStatsFromFixture,
} from "./mapLineupPlayerStats";
import type { SmFixture } from "@/lib/sportmonks/types";

describe("isGoalkeeperLineup", () => {
  it("treats SportMonks position 24 as goalkeeper", () => {
    expect(isGoalkeeperLineup({ player_id: 1, position_id: 24 })).toBe(true);
  });

  it("does not treat defenders (position 25) as goalkeepers", () => {
    expect(
      isGoalkeeperLineup({
        player_id: 15665,
        player_name: "Ethan Pinnock",
        position_id: 25,
        type_id: 11,
      })
    ).toBe(false);
  });

  it("does not treat lineup type_id 11 as a position", () => {
    expect(isGoalkeeperLineup({ player_id: 2, type_id: 11, position_id: 26 })).toBe(
      false
    );
  });
});

describe("mapSportmonksGkStatsFromFixture", () => {
  it("picks the starting keeper even when a defender appears first", () => {
    const fixture = {
      id: 99,
      lineups: [
        {
          team_id: 117,
          player_id: 15665,
          player_name: "Ethan Pinnock",
          position_id: 25,
          type_id: 11,
          formation_position: 4,
        },
        {
          team_id: 117,
          player_id: 28912807,
          player_name: "Carl Rushworth",
          position_id: 24,
          type_id: 11,
          formation_position: 1,
        },
        {
          team_id: 52,
          player_id: 538472,
          player_name: "Djordje Petrovic",
          position_id: 24,
          type_id: 11,
          formation_position: 1,
        },
      ],
      scores: [],
    } as unknown as SmFixture;

    const rows = mapSportmonksGkStatsFromFixture({
      fixture,
      teamStats: [
        {
          match_sm_id: 99,
          team_sm_id: 117,
          psxg_faced: 1.2,
          gk_saves: 3,
        },
        {
          match_sm_id: 99,
          team_sm_id: 52,
          psxg_faced: 0.8,
          gk_saves: 2,
          shots_on_target: 4,
        },
      ] as never,
      homeId: 52,
      awayId: 117,
    });

    const ids = rows.map((r) => r.player_sm_id).sort();
    expect(ids).toEqual([538472, 28912807].sort());
    expect(rows.every((r) => r.is_goalkeeper)).toBe(true);
  });
});
