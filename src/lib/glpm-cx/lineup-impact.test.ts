import { describe, expect, it } from "vitest";
import {
  buildLineupRates,
  computeCxLineupImpact,
  computeSideLineupResidual,
  shrinkXg90,
  type LineupHistoryAppearance,
  type LineupRatePlayer,
  type PlayerMatchXgRow,
} from "./lineup-impact";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import type { LineupBucket } from "@/lib/glpm/lineup-positions";

function player(
  id: number,
  bucket: LineupBucket,
  xg90: number,
  starts = 10
): LineupRatePlayer {
  return {
    playerSmId: id,
    name: `P${id}`,
    bucket,
    minutes: starts * 80,
    xg: xg90 * ((starts * 80) / 90),
    starts,
    startMinutes: starts * 80,
    benchApps: 2,
    benchMinutes: 36,
    xg90,
  };
}

function typicalSquad(): LineupRatePlayer[] {
  return [
    player(1, "GK", 0),
    player(2, "DEF", 0.04),
    player(3, "DEF", 0.05),
    player(4, "DEF", 0.03),
    player(5, "DEF", 0.04),
    player(6, "MID", 0.12),
    player(7, "MID", 0.1),
    player(8, "MID", 0.11),
    player(9, "FWD", 0.7, 12),
    player(10, "FWD", 0.28),
    player(11, "FWD", 0.22),
    player(12, "FWD", 0.18, 2),
    player(13, "DEF", 0.03, 3),
    player(14, "MID", 0.08, 3),
  ];
}

describe("player-xG lineup residual", () => {
  it("shrinks low-minute cameo rates toward the position prior", () => {
    const shrunk = shrinkXg90(0.9, 40, 0.28);
    expect(shrunk).toBeLessThan(0.5);
    expect(shrunk).toBeGreaterThan(0.28);
  });

  it("stays near 1 when the selected XI matches the typical XI", () => {
    const squad = typicalSquad();
    const starters = squad.slice(0, 11).map((p) => ({
      playerSmId: p.playerSmId,
      bucket: p.bucket,
      playerName: p.name,
    }));
    const out = computeSideLineupResidual({
      squad,
      starters,
      nMatches: 12,
    });
    expect(out.attackMult).toBeGreaterThan(0.97);
    expect(out.attackMult).toBeLessThan(1.03);
  });

  it("lowers attack when a high-xG starter is replaced by a weaker deputy", () => {
    const squad = typicalSquad();
    const starters = squad.slice(0, 11).map((p) => ({
      playerSmId: p.playerSmId,
      bucket: p.bucket,
      playerName: p.name,
    }));
    starters[8] = { playerSmId: 12, bucket: "FWD", playerName: "P12" };
    const out = computeSideLineupResidual({
      squad,
      starters,
      nMatches: 12,
    });
    expect(out.attackMult).toBeLessThan(1);
    expect(out.deltas.some((d) => d.note.includes("P9 out, P12 starts"))).toBe(true);
    expect(out.deltas.some((d) => d.replacementName === "P12")).toBe(true);
  });

  it("names the replacement even when the starter is listed in another bucket", () => {
    const squad = typicalSquad();
    const starters = squad.slice(0, 11).map((p) => ({
      playerSmId: p.playerSmId,
      bucket: p.bucket,
      playerName: p.name,
    }));
    starters[9] = { playerSmId: 12, bucket: "MID", playerName: "P12" };
    const out = computeSideLineupResidual({
      squad,
      starters,
      nMatches: 12,
    });
    const change = out.deltas.find((d) => d.playerSmId === 10);
    expect(change?.replacementName).toBe("P12");
    expect(change?.note).toBe("P10 out, P12 starts");
  });

  it("includes bench minutes in the projection", () => {
    const history: LineupHistoryAppearance[] = [];
    const xgRows: PlayerMatchXgRow[] = [];
    for (let match = 1; match <= 6; match += 1) {
      for (const p of typicalSquad()) {
        const started = p.playerSmId <= 11;
        history.push({
          playerSmId: p.playerSmId,
          name: p.name,
          bucket: p.bucket,
          started,
          minutes: started ? 80 : 20,
          matchSmId: match,
        });
        xgRows.push({
          playerSmId: p.playerSmId,
          matchSmId: match,
          xg: started ? p.xg90 * (80 / 90) : 0.08,
          minutes: started ? 80 : 20,
        });
      }
    }
    const rates = buildLineupRates({ history, xgRows });
    const bench = rates.players.find((p) => p.playerSmId === 12);
    expect(bench?.benchApps).toBe(6);
    expect(bench?.xg).toBeGreaterThan(0);
  });

  it("holds at 1 when the preferred CX XI is missing", async () => {
    const out = await computeCxLineupImpact({} as SupabaseClient<Database>, {
      homeTeamSmId: 1,
      awayTeamSmId: 2,
      seasonId: 3,
      lineupEligible: false,
    });
    expect(out.homeMult).toBe(1);
    expect(out.awayMult).toBe(1);
    expect(out.confirmed).toBe(false);
  });

  it("holds at 1 when there is not enough history", () => {
    const out = computeSideLineupResidual({
      squad: typicalSquad(),
      starters: typicalSquad()
        .slice(0, 11)
        .map((p) => ({ playerSmId: p.playerSmId, bucket: p.bucket })),
      nMatches: 1,
    });
    expect(out.attackMult).toBe(1);
    expect(out.defenceMult).toBe(1);
  });
});
