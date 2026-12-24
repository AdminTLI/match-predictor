import { describe, expect, it } from "vitest";
import { lastPlayedXiFromFixture, lastPlayedXiFromHistory, nextMatchSourceLabel } from "./team-page-xi";
import type { SmFixture } from "@/lib/sportmonks/types";
import type { ResolvedXi } from "./resolve-default-xi";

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

describe("lastPlayedXiFromFixture", () => {
  it("reconstructs the official XI from a finished match payload", () => {
    const fixture = {
      id: 1,
      metadata: [{ type_id: 572, values: { confirmed: true } }],
      lineups: [
        ...starters(10),
        {
          team_id: 10,
          type_id: 12,
          player_id: 999,
          player_name: "Bench",
          position_id: 26,
        },
      ],
      formations: [{ participant_id: 10, formation: "4-3-3" }],
    } as SmFixture;
    const xi = lastPlayedXiFromFixture(fixture, 10);
    expect(xi?.players).toHaveLength(11);
    expect(xi?.formation).toBe("4-3-3");
    expect(xi?.sourceLabel).toBe("Official XI");
  });
});

describe("lastPlayedXiFromHistory", () => {
  it("splits starters and bench", () => {
    const rows = [
      ...Array.from({ length: 11 }, (_, i) => ({
        player_sm_id: i + 1,
        player_name: `S${i + 1}`,
        position_bucket: i === 0 ? "GK" : i < 5 ? "DEF" : i < 8 ? "MID" : "FWD",
        jersey_number: i + 1,
        started: true,
        formation: "4-3-3",
      })),
      {
        player_sm_id: 20,
        player_name: "Sub",
        position_bucket: "MID",
        jersey_number: 20,
        started: false,
        formation: "4-3-3",
      },
    ];
    const result = lastPlayedXiFromHistory(rows);
    expect(result?.xi.players).toHaveLength(11);
    expect(result?.bench).toHaveLength(1);
  });
});

describe("nextMatchSourceLabel", () => {
  it("labels official, predicted, and estimated sources", () => {
    const base = { formation: "4-3-3", players: [], unavailableReason: null };
    expect(nextMatchSourceLabel({ ...base, source: "official", sourceLabel: "Official confirmed XI" } as ResolvedXi)).toBe(
      "Official"
    );
    expect(nextMatchSourceLabel({ ...base, source: "predicted", sourceLabel: "Predicted XI" } as ResolvedXi)).toBe(
      "Predicted"
    );
    expect(nextMatchSourceLabel({ ...base, source: "estimated", sourceLabel: "BeyondxG estimated XI" } as ResolvedXi)).toBe(
      "Estimated"
    );
  });
});
