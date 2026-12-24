import { describe, expect, it } from "vitest";
import {
  assignFormationSlots,
  placeTeamOnSharedPitch,
  placeXiOnPitch,
  teamLeftIndex,
  type PitchPlayer,
} from "./lineup-pitch";

function player(
  id: number,
  name: string,
  bucket: PitchPlayer["bucket"],
  field?: string
): PitchPlayer {
  return { playerSmId: id, playerName: name, bucket, formationField: field ?? null };
}

describe("teamLeftIndex", () => {
  it("puts the home right-back on the right and the away right-back on the right", () => {
    expect(teamLeftIndex(1, 4, "home")).toBe(3);
    expect(teamLeftIndex(4, 4, "home")).toBe(0);
    expect(teamLeftIndex(1, 4, "away")).toBe(0);
    expect(teamLeftIndex(4, 4, "away")).toBe(3);
  });
});

describe("placeXiOnPitch", () => {
  it("places Cash on the home right and Digne on the away left from SportMonks slots", () => {
    const home = placeXiOnPitch(
      [
        player(1, "Zion Suzuki", "GK", "1:1"),
        player(2, "Matty Cash", "DEF", "2:1"),
        player(3, "Centre A", "DEF", "2:2"),
        player(4, "Centre B", "DEF", "2:3"),
        player(5, "Ian Maatsen", "DEF", "2:4"),
      ],
      "4-2-3-1",
      "home"
    );
    const away = placeXiOnPitch(
      [
        player(11, "Keeper", "GK", "1:1"),
        player(12, "Lucas Digne", "DEF", "2:1"),
        player(13, "Centre A", "DEF", "2:2"),
        player(14, "Centre B", "DEF", "2:3"),
        player(15, "Matty Cash", "DEF", "2:4"),
      ],
      "4-4-2",
      "away"
    );
    const cash = home.find((row) => row.playerName === "Matty Cash");
    const maatsen = home.find((row) => row.playerName === "Ian Maatsen");
    const digne = away.find((row) => row.playerName === "Lucas Digne");
    const awayCash = away.find((row) => row.playerName === "Matty Cash");
    expect(cash?.x).toBeGreaterThan(maatsen?.x ?? 0);
    expect(cash?.roleLabel).toBe("Right Back");
    expect(maatsen?.roleLabel).toBe("Left Back");
    expect(digne?.x).toBeLessThan(awayCash?.x ?? 100);
    expect(digne?.roleLabel).toBe("Left Back");
    expect(awayCash?.roleLabel).toBe("Right Back");
  });

  it("keeps the keeper at the back on both vertical and horizontal pitches", () => {
    const players = [
      player(1, "Zion Suzuki", "GK", "1:1"),
      player(2, "Matty Cash", "DEF", "2:1"),
      player(3, "Centre A", "DEF", "2:2"),
      player(4, "Centre B", "DEF", "2:3"),
      player(5, "Ian Maatsen", "DEF", "2:4"),
      player(11, "Nicolas Jackson", "FWD", "5:1"),
    ];
    const vertical = placeXiOnPitch(players, "4-2-3-1", "home", "vertical");
    const horizontal = placeXiOnPitch(players, "4-2-3-1", "home", "horizontal");
    const keeperV = vertical.find((row) => row.bucket === "GK");
    const strikerV = vertical.find((row) => row.playerName === "Nicolas Jackson");
    const keeperH = horizontal.find((row) => row.bucket === "GK");
    const strikerH = horizontal.find((row) => row.playerName === "Nicolas Jackson");
    const cashH = horizontal.find((row) => row.playerName === "Matty Cash");
    const maatsenH = horizontal.find((row) => row.playerName === "Ian Maatsen");
    expect(keeperV?.y).toBeGreaterThan(strikerV?.y ?? 0);
    expect(keeperH?.x).toBeLessThan(strikerH?.x ?? 100);
    expect(keeperH?.x).toBeLessThanOrEqual(11);
    expect(keeperV?.y).toBeGreaterThanOrEqual(89);
    expect(maatsenH?.y).toBeLessThan(cashH?.y ?? 100);
  });

  it("puts home and away on opposite halves and faces them toward each other", () => {
    const homePlayers = [
      player(1, "Zion Suzuki", "GK", "1:1"),
      player(2, "Matty Cash", "DEF", "2:1"),
      player(5, "Ian Maatsen", "DEF", "2:4"),
      player(11, "Nicolas Jackson", "FWD", "5:1"),
    ];
    const awayPlayers = [
      player(21, "James Trafford", "GK", "1:1"),
      player(22, "Jayden Bogle", "MID", "3:4"),
      player(23, "Gabriel Gudmundsson", "MID", "3:1"),
      player(29, "Dominic Calvert-Lewin", "FWD", "5:1"),
    ];
    const verticalHome = placeTeamOnSharedPitch(homePlayers, "4-2-3-1", "home", "vertical");
    const verticalAway = placeTeamOnSharedPitch(awayPlayers, "3-4-2-1", "away", "vertical");
    const horizontalHome = placeTeamOnSharedPitch(homePlayers, "4-2-3-1", "home", "horizontal");
    const horizontalAway = placeTeamOnSharedPitch(awayPlayers, "3-4-2-1", "away", "horizontal");

    expect(verticalHome.find((row) => row.bucket === "GK")?.y).toBeGreaterThan(50);
    expect(verticalAway.find((row) => row.bucket === "GK")?.y).toBeLessThan(50);
    expect(verticalHome.find((row) => row.playerName === "Ian Maatsen")?.x).toBeLessThan(
      verticalHome.find((row) => row.playerName === "Matty Cash")?.x ?? 0
    );
    expect(verticalAway.find((row) => row.playerName === "Gabriel Gudmundsson")?.x).toBeGreaterThan(
      verticalAway.find((row) => row.playerName === "Jayden Bogle")?.x ?? 100
    );

    expect(horizontalHome.find((row) => row.bucket === "GK")?.x).toBeLessThan(50);
    expect(horizontalAway.find((row) => row.bucket === "GK")?.x).toBeGreaterThan(50);
    expect(horizontalHome.find((row) => row.playerName === "Ian Maatsen")?.y).toBeLessThan(
      horizontalHome.find((row) => row.playerName === "Matty Cash")?.y ?? 0
    );
    expect(horizontalAway.find((row) => row.playerName === "Gabriel Gudmundsson")?.y).toBeGreaterThan(
      horizontalAway.find((row) => row.playerName === "Jayden Bogle")?.y ?? 100
    );
  });

  it("places full-backs higher than centre-backs on the same defensive line", () => {
    const placed = placeTeamOnSharedPitch(
      [
        player(1, "Zion Suzuki", "GK", "1:1"),
        { ...player(2, "Matty Cash", "DEF", "2:1"), roleLabel: "Right Back" },
        { ...player(3, "Victor Lindelof", "DEF", "2:2"), roleLabel: "Centre Back" },
        { ...player(4, "Pau Torres", "DEF", "2:3"), roleLabel: "Centre Back" },
        { ...player(5, "Ian Maatsen", "DEF", "2:4"), roleLabel: "Left Back" },
      ],
      "4-2-3-1",
      "home",
      "horizontal"
    );
    const cash = placed.find((row) => row.playerName === "Matty Cash");
    const lindelof = placed.find((row) => row.playerName === "Victor Lindelof");
    const maatsen = placed.find((row) => row.playerName === "Ian Maatsen");
    expect(cash?.x).toBeGreaterThan(lindelof?.x ?? 100);
    expect(maatsen?.x).toBeGreaterThan(lindelof?.x ?? 100);
  });

  it("keeps the two attacking midfielders in a 3-4-2-1 closer to the middle than the wing-backs", () => {
    const placed = placeTeamOnSharedPitch(
      [
        { ...player(2, "Jayden Bogle", "MID", "3:4"), roleLabel: "Right Midfield" },
        { ...player(3, "Gabriel Gudmundsson", "MID", "3:1"), roleLabel: "Left Midfield" },
        { ...player(8, "Sean Longstaff", "MID", "4:2"), roleLabel: "Attacking Midfield" },
        { ...player(10, "Harry Wilson", "MID", "4:1"), roleLabel: "Attacking Midfield" },
      ],
      "3-4-2-1",
      "away",
      "vertical"
    );
    const longstaff = placed.find((row) => row.playerName === "Sean Longstaff");
    const wilson = placed.find((row) => row.playerName === "Harry Wilson");
    const bogle = placed.find((row) => row.playerName === "Jayden Bogle");
    const gudmundsson = placed.find((row) => row.playerName === "Gabriel Gudmundsson");
    const midGap = Math.abs((longstaff?.x ?? 0) - 50) + Math.abs((wilson?.x ?? 0) - 50);
    const wingGap = Math.abs((bogle?.x ?? 0) - 50) + Math.abs((gudmundsson?.x ?? 0) - 50);
    expect(midGap).toBeLessThan(wingGap);
    expect(Math.abs((longstaff?.x ?? 0) - 50)).toBeLessThan(22);
    expect(Math.abs((wilson?.x ?? 0) - 50)).toBeLessThan(22);
  });

  it("pushes 3-5-2 wing-backs ahead of the central midfielders", () => {
    const placed = placeTeamOnSharedPitch(
      [
        player(1, "Keeper", "GK", "1:1"),
        { ...player(2, "Centre A", "DEF", "2:1"), roleLabel: "Centre Back" },
        { ...player(3, "Centre B", "DEF", "2:2"), roleLabel: "Centre Back" },
        { ...player(4, "Centre C", "DEF", "2:3"), roleLabel: "Centre Back" },
        { ...player(5, "Wing Back R", "MID", "3:1"), roleLabel: "Right Midfield" },
        { ...player(6, "Mid A", "MID", "3:2"), roleLabel: "Central Midfield" },
        { ...player(7, "Mid B", "MID", "3:3"), roleLabel: "Central Midfield" },
        { ...player(8, "Mid C", "MID", "3:4"), roleLabel: "Central Midfield" },
        { ...player(9, "Wing Back L", "MID", "3:5"), roleLabel: "Left Midfield" },
        { ...player(10, "Striker A", "FWD", "4:1"), roleLabel: "Centre Forward" },
        { ...player(11, "Striker B", "FWD", "4:2"), roleLabel: "Centre Forward" },
      ],
      "3-5-2",
      "home",
      "horizontal"
    );
    const wing = placed.find((row) => row.playerName === "Wing Back L");
    const mid = placed.find((row) => row.playerName === "Mid B");
    const centre = placed.find((row) => row.playerName === "Centre B");
    expect(wing?.x).toBeGreaterThan(mid?.x ?? 100);
    expect(mid?.x).toBeGreaterThan(centre?.x ?? 100);
  });

  it("assigns formation slots when an estimated XI has no fields", () => {
    const players: PitchPlayer[] = [
      player(1, "Keeper", "GK"),
      player(2, "Def A", "DEF"),
      player(3, "Def B", "DEF"),
      player(4, "Def C", "DEF"),
      player(5, "Def D", "DEF"),
      player(6, "Mid A", "MID"),
      player(7, "Mid B", "MID"),
      player(8, "Mid C", "MID"),
      player(9, "Fwd A", "FWD"),
      player(10, "Fwd B", "FWD"),
      player(11, "Fwd C", "FWD"),
    ];
    const placed = placeXiOnPitch(players, "4-3-3", "home");
    expect(placed).toHaveLength(11);
    expect(new Set(placed.map((row) => row.formationField)).size).toBe(11);
    expect(placed.find((row) => row.bucket === "GK")?.formationField).toBe("1:1");
    const assigned = assignFormationSlots(players, "4-3-3", "away");
    expect(assigned.filter((row) => row.formationField).length).toBe(11);
  });
});
