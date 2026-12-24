/**
 * Pitch slots for starting XIs.
 * SportMonks formation_field is "line:spot". Home spots run right to left;
 * away spots run left to right. Layout uses the team's own left and right.
 */

import { parseFormationCounts, type LineupBucket } from "@/lib/glpm/lineup-positions";

export type PitchSide = "home" | "away";
export type PitchOrientation = "vertical" | "horizontal";

export type PitchPlayer = {
  playerSmId: number;
  playerName: string;
  bucket: LineupBucket;
  jerseyNumber?: number | null;
  formationField?: string | null;
  formationPosition?: number | null;
  detailedPositionId?: number | null;
  roleLabel?: string | null;
};

export type PlacedPitchPlayer = PitchPlayer & {
  line: number;
  spot: number;
  leftIndex: number;
  lineCount: number;
  x: number;
  y: number;
  roleLabel: string;
  shortName: string;
};

const DETAILED_ROLE: Record<number, string> = {
  24: "Goalkeeper",
  25: "Defender",
  26: "Midfielder",
  27: "Attacker",
  148: "Centre Back",
  149: "Defensive Midfield",
  150: "Attacking Midfield",
  151: "Centre Forward",
  152: "Left Wing",
  153: "Central Midfield",
  154: "Right Back",
  155: "Left Back",
  156: "Right Wing",
  157: "Left Midfield",
  158: "Right Midfield",
  163: "Secondary Striker",
};

const ROLE_SHORT: Record<string, string> = {
  Goalkeeper: "GK",
  Defender: "DF",
  Midfielder: "MF",
  Attacker: "FW",
  "Centre Back": "CB",
  "Defensive Midfield": "DM",
  "Attacking Midfield": "AM",
  "Centre Forward": "ST",
  "Left Wing": "LW",
  "Central Midfield": "CM",
  "Right Back": "RB",
  "Left Back": "LB",
  "Right Wing": "RW",
  "Left Midfield": "LM",
  "Right Midfield": "RM",
  "Secondary Striker": "SS",
};

export function detailedRoleLabel(id: number | null | undefined): string | null {
  if (id == null) return null;
  return DETAILED_ROLE[id] ?? null;
}

export function shortRoleLabel(role: string | null | undefined): string | null {
  if (!role) return null;
  return ROLE_SHORT[role] ?? role;
}

export function parseFormationField(
  value: string | null | undefined
): { line: number; spot: number } | null {
  const raw = String(value ?? "").trim();
  const match = /^(\d+)\s*:\s*(\d+)$/.exec(raw);
  if (!match) return null;
  const line = Number(match[1]);
  const spot = Number(match[2]);
  if (!Number.isFinite(line) || !Number.isFinite(spot) || line < 1 || spot < 1) return null;
  return { line, spot };
}

export function formationLines(formation: string | null | undefined): number[] | null {
  const counts = parseFormationCounts(formation);
  if (!counts) return null;
  const parts = counts.formation.split(/[-:]/).map((part) => Number(part.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 1)) return null;
  return parts;
}

/**
 * Across-pitch position from 0 (team left) to 1 (team right).
 * Lines of two sit in the half-spaces instead of on the touchlines.
 */
export function lineAcrossT(leftIndex: number, lineCount: number): number {
  if (lineCount <= 1) return 0.5;
  const edge = lineCount === 2 ? 0.34 : lineCount === 3 ? 0.16 : 0.04;
  return edge + (leftIndex / (lineCount - 1)) * (1 - edge * 2);
}

/** Index 0 is the team's left when attacking up the pitch. */
export function teamLeftIndex(spot: number, lineCount: number, side: PitchSide): number {
  if (lineCount <= 1) return 0;
  return side === "home" ? lineCount - spot : spot - 1;
}

export function spotForLeftIndex(leftIndex: number, lineCount: number, side: PitchSide): number {
  if (lineCount <= 1) return 1;
  return side === "home" ? lineCount - leftIndex : leftIndex + 1;
}

export function pitchSurname(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return name;
  return parts[parts.length - 1] ?? name;
}

function roleForLine(lineIndex: number, lineTotal: number, leftIndex: number, lineCount: number): string {
  if (lineIndex === 0) return "Goalkeeper";
  const last = lineIndex === lineTotal - 1;
  const wideLeft = leftIndex === 0;
  const wideRight = leftIndex === lineCount - 1;
  if (lineIndex === 1) {
    if (lineCount >= 4 && wideLeft) return "Left Back";
    if (lineCount >= 4 && wideRight) return "Right Back";
    return "Centre Back";
  }
  if (last) {
    if (lineCount === 1) return "Centre Forward";
    if (lineCount >= 3 && wideLeft) return "Left Wing";
    if (lineCount >= 3 && wideRight) return "Right Wing";
    return "Centre Forward";
  }
  if (lineCount >= 3 && wideLeft) return "Left Midfield";
  if (lineCount >= 3 && wideRight) return "Right Midfield";
  if (lineIndex === lineTotal - 2 && lineCount <= 3) return "Attacking Midfield";
  return "Central Midfield";
}

function lineCountsFromPlayers(
  players: PitchPlayer[],
  formation: string | null | undefined
): Map<number, number> {
  const counts = new Map<number, number>();
  const lines = formationLines(formation);
  if (lines) {
    counts.set(1, 1);
    lines.forEach((count, index) => counts.set(index + 2, count));
    return counts;
  }
  for (const player of players) {
    const field = parseFormationField(player.formationField);
    if (!field) continue;
    counts.set(field.line, Math.max(counts.get(field.line) ?? 0, field.spot));
  }
  return counts;
}

export function assignFormationSlots<T extends PitchPlayer>(
  players: T[],
  formation: string | null | undefined,
  side: PitchSide
): T[] {
  if (players.length > 0 && players.every((player) => parseFormationField(player.formationField))) {
    return players;
  }
  const lines = formationLines(formation) ?? formationLines("4-3-3")!;
  const buckets: Record<LineupBucket, T[]> = { GK: [], DEF: [], MID: [], FWD: [] };
  for (const player of players) buckets[player.bucket].push(player);

  const placed: T[] = [];
  const take = (bucket: LineupBucket, count: number) => buckets[bucket].splice(0, count);

  const gk = take("GK", 1)[0];
  if (gk) {
    placed.push({
      ...gk,
      formationField: "1:1",
      formationPosition: 1,
    });
  }

  let position = 2;
  lines.forEach((count, index) => {
    const line = index + 2;
    const bucket: LineupBucket = index === 0 ? "DEF" : index === lines.length - 1 ? "FWD" : "MID";
    const row = take(bucket, count);
    row.forEach((player, leftIndex) => {
      const spot = spotForLeftIndex(leftIndex, count, side);
      placed.push({
        ...player,
        formationField: `${line}:${spot}`,
        formationPosition: position,
      });
      position += 1;
    });
  });

  const leftovers = [...buckets.GK, ...buckets.DEF, ...buckets.MID, ...buckets.FWD];
  return [...placed, ...leftovers];
}

export function placeXiOnPitch(
  players: PitchPlayer[],
  formation: string | null | undefined,
  side: PitchSide,
  orientation: PitchOrientation = "vertical"
): PlacedPitchPlayer[] {
  const slotted = assignFormationSlots(players, formation, side);
  const counts = lineCountsFromPlayers(slotted, formation);
  const lines = [...counts.keys()].sort((a, b) => a - b);
  const lineTotal = lines.length || 1;

  return slotted.flatMap((player) => {
    const field = parseFormationField(player.formationField);
    if (!field) return [];
    const lineCount = counts.get(field.line) ?? 1;
    const leftIndex = teamLeftIndex(field.spot, lineCount, side);
    const lineIndex = Math.max(0, lines.indexOf(field.line));
    const roleLabel =
      player.roleLabel ||
      detailedRoleLabel(player.detailedPositionId) ||
      roleForLine(lineIndex, lineTotal, leftIndex, lineCount);
    const alongPad = 16;
    const across = 8 + lineAcrossT(leftIndex, lineCount) * 84;
    const baseAlong =
      lineTotal === 1
        ? 50
        : alongPad + (lineIndex * (100 - alongPad * 2)) / Math.max(1, lineTotal - 1);
    const lineSpan = lineTotal <= 1 ? 12 : (100 - alongPad * 2) / Math.max(1, lineTotal - 1);
    const nudge = Math.max(-0.35, Math.min(0.4, roleDepthNudge(roleLabel, { formation, lineIndex, lineTotal })));
    const along =
      roleLabel === "Goalkeeper"
        ? 10
        : Math.max(8, Math.min(92, baseAlong + nudge * lineSpan));
    // Vertical: own goal at the bottom, team left on the viewer's left.
    // Horizontal: own goal on the left, team left toward the top.
    const x = orientation === "horizontal" ? along : across;
    const y = orientation === "horizontal" ? across : 100 - along;

    return [
      {
        ...player,
        line: field.line,
        spot: field.spot,
        leftIndex,
        lineCount,
        x,
        y,
        roleLabel,
        shortName: pitchSurname(player.playerName),
      },
    ];
  });
}

function backLinePlayers(formation: string | null | undefined): number | null {
  const lines = formationLines(formation);
  return lines?.[0] ?? null;
}

/** Positive values push the player toward the opposition goal. */
export function roleDepthNudge(
  role: string | null | undefined,
  opts?: {
    formation?: string | null;
    lineIndex?: number;
    lineTotal?: number;
  }
): number {
  const back = backLinePlayers(opts?.formation);
  const frontLine = opts?.lineIndex != null && opts.lineTotal != null && opts.lineIndex === opts.lineTotal - 1;
  const wingBackShape = back === 3 || back === 5;

  switch (role) {
    case "Goalkeeper":
      return 0;
    case "Centre Back":
      return -0.06;
    case "Left Back":
    case "Right Back":
      return wingBackShape ? 0.1 : 0.07;
    case "Defensive Midfield":
      return -0.05;
    case "Central Midfield":
      return 0;
    case "Left Midfield":
    case "Right Midfield":
      return wingBackShape ? 0.1 : 0.05;
    case "Attacking Midfield":
      return 0.03;
    case "Secondary Striker":
      return 0.05;
    case "Left Wing":
    case "Right Wing":
      return frontLine ? 0.01 : 0.06;
    case "Centre Forward":
    case "Attacker":
      return 0.06;
    default:
      return 0;
  }
}

function sharedHalfCoords(
  side: PitchSide,
  orientation: PitchOrientation,
  lineIndex: number,
  lineTotal: number,
  leftIndex: number,
  lineCount: number,
  roleLabel?: string | null,
  formation?: string | null
): { x: number; y: number } {
  const baseAlong = lineTotal <= 1 ? 0 : lineIndex / (lineTotal - 1);
  const step = lineTotal <= 1 ? 0.2 : 1 / (lineTotal - 1);
  const rawNudge = roleDepthNudge(roleLabel, { formation, lineIndex, lineTotal });
  const alongT = Math.max(
    0.02,
    Math.min(0.98, baseAlong + Math.max(-step * 0.35, Math.min(step * 0.4, rawNudge)))
  );
  const acrossT = lineAcrossT(leftIndex, lineCount);

  if (orientation === "vertical") {
    if (side === "home") {
      return {
        x: 10 + acrossT * 80,
        y: 91 - alongT * 38,
      };
    }
    return {
      x: 90 - acrossT * 80,
      y: 9 + alongT * 38,
    };
  }

  if (side === "home") {
    return {
      x: 6 + alongT * 41,
      y: 10 + acrossT * 80,
    };
  }
  return {
    x: 94 - alongT * 41,
    y: 90 - acrossT * 80,
  };
}

export function placeTeamOnSharedPitch(
  players: PitchPlayer[],
  formation: string | null | undefined,
  side: PitchSide,
  orientation: PitchOrientation
): PlacedPitchPlayer[] {
  const slotted = assignFormationSlots(players, formation, side);
  const counts = lineCountsFromPlayers(slotted, formation);
  const lines = [...counts.keys()].sort((a, b) => a - b);
  const lineTotal = lines.length || 1;

  return slotted.flatMap((player) => {
    const field = parseFormationField(player.formationField);
    if (!field) return [];
    const lineCount = counts.get(field.line) ?? 1;
    const leftIndex = teamLeftIndex(field.spot, lineCount, side);
    const lineIndex = Math.max(0, lines.indexOf(field.line));
    const roleLabel =
      player.roleLabel ||
      detailedRoleLabel(player.detailedPositionId) ||
      roleForLine(lineIndex, lineTotal, leftIndex, lineCount);
    const { x, y } = sharedHalfCoords(
      side,
      orientation,
      lineIndex,
      lineTotal,
      leftIndex,
      lineCount,
      roleLabel,
      formation
    );

    return [
      {
        ...player,
        line: field.line,
        spot: field.spot,
        leftIndex,
        lineCount,
        x,
        y,
        roleLabel,
        shortName: pitchSurname(player.playerName),
      },
    ];
  });
}
