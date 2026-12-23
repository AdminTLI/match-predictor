import { describe, expect, it } from "vitest";
import {
  isPreferredCxXi,
  officialXiFromFixture,
  predictedXiFromFixture,
} from "./resolve-default-xi";
import type { SmFixture } from "@/lib/sportmonks/types";

function starters(teamId: number) {
  const buckets = [24, 25, 25, 25, 25, 26, 26, 26, 27, 27, 27];
  return buckets.map((positionId, i) => ({
    team_id: teamId,
    type_id: 11,
    player_id: teamId * 100 + i + 1,
    player_name: `P${i + 1}`,
    position_id: positionId,
  }));
}

function predicted(teamId: number) {
  const buckets = [24, 25, 25, 25, 25, 26, 26, 26, 27, 27, 27];
  return buckets.map((positionId, i) => ({
    team_id: teamId,
    player_id: teamId * 100 + i + 1,
    player_name: `P${i + 1}`,
    position_id: positionId,
    formation: "4-3-3",
    formation_field: `${i + 1}`,
  }));
}

describe("XI source helpers", () => {
  it("reads an official confirmed XI", () => {
    const fixture = {
      id: 1,
      metadata: [{ type_id: 572, values: { confirmed: true } }],
      lineups: starters(10),
      formations: [{ participant_id: 10, formation: "4-3-3" }],
    } as SmFixture;
    const xi = officialXiFromFixture(fixture, 10);
    expect(xi?.source).toBe("official");
    expect(xi?.players).toHaveLength(11);
    expect(isPreferredCxXi(xi)).toBe(true);
  });

  it("reads a predicted XI without treating it as official", () => {
    const fixture = {
      id: 1,
      predictedLineups: predicted(10),
    } as SmFixture;
    expect(officialXiFromFixture(fixture, 10)).toBeNull();
    const xi = predictedXiFromFixture(fixture, 10);
    expect(xi?.source).toBe("predicted");
    expect(isPreferredCxXi(xi)).toBe(true);
  });

  it("does not treat an estimated XI as preferred for CX", () => {
    expect(
      isPreferredCxXi({
        source: "estimated",
        sourceLabel: "BeyondxG estimated XI",
        formation: "4-3-3",
        players: [],
        unavailableReason: null,
      })
    ).toBe(false);
  });
});
