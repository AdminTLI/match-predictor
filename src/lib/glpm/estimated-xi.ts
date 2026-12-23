/**
 * BeyondxG estimated starting XI from regular-season history.
 * Guardrails: 11 unique players, 1 GK, formation DEF/MID/FWD counts, drop sidelined.
 */

import {
  defaultFormationCounts,
  parseFormationCounts,
  type FormationCounts,
  type LineupBucket,
} from "@/lib/glpm/lineup-positions";

export type EstimatedXiPlayer = {
  playerSmId: number;
  playerName: string;
  bucket: LineupBucket;
  starts: number;
};

export type EstimatedXiResult =
  | {
      ok: true;
      formation: string;
      players: EstimatedXiPlayer[];
    }
  | {
      ok: false;
      reason: string;
    };

export function pickMostUsedFormation(formations: string[]): string | null {
  const counts = new Map<string, number>();
  for (const formation of formations) {
    const parsed = parseFormationCounts(formation);
    if (!parsed) continue;
    counts.set(parsed.formation, (counts.get(parsed.formation) ?? 0) + 1);
  }
  if (!counts.size) return null;
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

function takeFromBucket(
  pool: EstimatedXiPlayer[],
  bucket: LineupBucket,
  need: number,
  used: Set<number>
): EstimatedXiPlayer[] {
  const ranked = pool
    .filter((p) => p.bucket === bucket && !used.has(p.playerSmId))
    .sort((a, b) => b.starts - a.starts || a.playerName.localeCompare(b.playerName));
  const picked: EstimatedXiPlayer[] = [];
  for (const player of ranked) {
    if (picked.length >= need) break;
    picked.push(player);
    used.add(player.playerSmId);
  }
  return picked;
}

export function buildEstimatedXi(input: {
  players: EstimatedXiPlayer[];
  formations?: string[];
  unavailablePlayerIds?: Iterable<number>;
}): EstimatedXiResult {
  const unavailable = new Set(input.unavailablePlayerIds ?? []);
  const available = input.players.filter((p) => !unavailable.has(p.playerSmId));
  if (available.length < 11) {
    return { ok: false, reason: "Unavailable" };
  }

  const ranked = [
    ...new Set(
      [...(input.formations ?? [])]
        .map((formation) => parseFormationCounts(formation)?.formation)
        .filter((formation): formation is string => Boolean(formation))
    ),
  ].sort((a, b) => {
    const aCount = (input.formations ?? []).filter((f) => parseFormationCounts(f)?.formation === a).length;
    const bCount = (input.formations ?? []).filter((f) => parseFormationCounts(f)?.formation === b).length;
    return bCount - aCount || a.localeCompare(b);
  });
  const candidates = [...ranked, defaultFormationCounts().formation, "4-3-3", "4-4-2", "3-5-2", "4-2-3-1"];

  for (const formation of candidates) {
    const counts: FormationCounts | null = parseFormationCounts(formation);
    if (!counts) continue;
    const used = new Set<number>();
    const gks = takeFromBucket(available, "GK", counts.GK, used);
    const defs = takeFromBucket(available, "DEF", counts.DEF, used);
    const mids = takeFromBucket(available, "MID", counts.MID, used);
    const fwds = takeFromBucket(available, "FWD", counts.FWD, used);
    if (
      gks.length !== counts.GK ||
      defs.length !== counts.DEF ||
      mids.length !== counts.MID ||
      fwds.length !== counts.FWD
    ) {
      continue;
    }
    const players = [...gks, ...defs, ...mids, ...fwds];
    const unique = new Set(players.map((p) => p.playerSmId));
    if (players.length !== 11 || unique.size !== 11) continue;
    if (players.filter((p) => p.bucket === "GK").length !== 1) continue;
    return { ok: true, formation: counts.formation, players };
  }

  return { ok: false, reason: "Unavailable" };
}

export function validateCustomXi(input: {
  formation: string;
  players: Array<{ playerSmId: number; bucket: LineupBucket }>;
}): { ok: true } | { ok: false; reason: string } {
  const counts = parseFormationCounts(input.formation);
  if (!counts) return { ok: false, reason: "Choose a valid formation." };
  const unique = new Set(input.players.map((p) => p.playerSmId));
  if (input.players.length !== 11 || unique.size !== 11) {
    return { ok: false, reason: "A custom XI needs 11 unique players." };
  }
  const tally = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const player of input.players) tally[player.bucket] += 1;
  if (tally.GK !== 1) return { ok: false, reason: "A custom XI needs exactly 1 goalkeeper." };
  if (tally.DEF !== counts.DEF || tally.MID !== counts.MID || tally.FWD !== counts.FWD) {
    return { ok: false, reason: "Player positions must match the chosen formation." };
  }
  return { ok: true };
}
