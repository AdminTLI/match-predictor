import { describe, expect, it } from "vitest";
import { buildEstimatedXi, validateCustomXi, type EstimatedXiPlayer } from "./estimated-xi";

function player(
  id: number,
  bucket: EstimatedXiPlayer["bucket"],
  starts = 10
): EstimatedXiPlayer {
  return { playerSmId: id, playerName: `P${id}`, bucket, starts };
}

const squad: EstimatedXiPlayer[] = [
  player(1, "GK", 20),
  player(2, "GK", 2),
  player(3, "DEF", 18),
  player(4, "DEF", 17),
  player(5, "DEF", 16),
  player(6, "DEF", 15),
  player(7, "DEF", 4),
  player(8, "MID", 19),
  player(9, "MID", 18),
  player(10, "MID", 17),
  player(11, "MID", 5),
  player(12, "FWD", 16),
  player(13, "FWD", 15),
  player(14, "FWD", 14),
  player(15, "FWD", 3),
];

describe("buildEstimatedXi", () => {
  it("builds a 4-3-3 with 11 unique players and 1 GK", () => {
    const xi = buildEstimatedXi({ players: squad, formations: ["4-3-3", "4-3-3", "3-5-2"] });
    expect(xi.ok).toBe(true);
    if (!xi.ok) return;
    expect(xi.players).toHaveLength(11);
    expect(new Set(xi.players.map((p) => p.playerSmId)).size).toBe(11);
    expect(xi.players.filter((p) => p.bucket === "GK")).toHaveLength(1);
    expect(xi.players.filter((p) => p.bucket === "DEF")).toHaveLength(4);
    expect(xi.players.filter((p) => p.bucket === "MID")).toHaveLength(3);
    expect(xi.players.filter((p) => p.bucket === "FWD")).toHaveLength(3);
  });

  it("drops sidelined players and fails to Unavailable when a line cannot be filled", () => {
    const xi = buildEstimatedXi({
      players: squad,
      formations: ["4-3-3"],
      unavailablePlayerIds: [3, 4, 5, 6],
    });
    expect(xi.ok).toBe(false);
    if (xi.ok) return;
    expect(xi.reason).toBe("Unavailable");
  });

  it("falls back to a fillable formation from starting history", () => {
    const xi = buildEstimatedXi({
      players: squad,
      formations: ["3-4-2-1", "3-4-2-1", "4-3-3"],
    });
    expect(xi.ok).toBe(true);
    if (!xi.ok) return;
    expect(xi.players).toHaveLength(11);
    expect(xi.players.filter((p) => p.bucket === "GK")).toHaveLength(1);
  });

  it("never ships a defenders-only XI", () => {
    const defsOnly: EstimatedXiPlayer[] = Array.from({ length: 11 }, (_, i) =>
      player(i + 1, i === 0 ? "GK" : "DEF")
    );
    const xi = buildEstimatedXi({ players: defsOnly, formations: ["4-3-3"] });
    expect(xi.ok).toBe(false);
  });
});

describe("validateCustomXi", () => {
  it("accepts a formation-matched XI", () => {
    const players = [
      { playerSmId: 1, bucket: "GK" as const },
      ...[2, 3, 4, 5].map((id) => ({ playerSmId: id, bucket: "DEF" as const })),
      ...[6, 7, 8].map((id) => ({ playerSmId: id, bucket: "MID" as const })),
      ...[9, 10, 11].map((id) => ({ playerSmId: id, bucket: "FWD" as const })),
    ];
    expect(validateCustomXi({ formation: "4-3-3", players }).ok).toBe(true);
  });
});
