/**
 * Player-xG lineup residual for GLPM-CX.
 * Does not modify frozen GLPM; returns multipliers applied post-hoc to base xG.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { unavailablePlayerIds, loadTeamAvailability } from "@/lib/glpm/availability";
import { isPreferredCxXi, type ResolvedXi, type ResolvedXiPlayer } from "@/lib/glpm/resolve-default-xi";
import type { LineupBucket } from "@/lib/glpm/lineup-positions";

type Client = SupabaseClient<Database>;

export const LINEUP_ATTACK_MIN = 0.88;
export const LINEUP_ATTACK_MAX = 1.1;
export const LINEUP_DEFENCE_MIN = 0.96;
export const LINEUP_DEFENCE_MAX = 1.06;
export const LINEUP_MINUTES_FLOOR = 270;
export const LINEUP_SHRINK_MINUTES = 450;
export const LINEUP_COVERAGE_MIN = 0.5;

const DEFAULT_START_MINUTES = 80;
const POSITION_PRIORS: Record<LineupBucket, number> = {
  GK: 0,
  DEF: 0.05,
  MID: 0.12,
  FWD: 0.28,
};

export type CxLineupPlayerDelta = {
  playerSmId: number | null;
  name: string;
  role: "attack" | "midfield" | "defence" | "goalkeeper" | "unknown";
  impact: number;
  note: string;
  replacementSmId?: number | null;
  replacementName?: string | null;
};

export type CxLineupImpact = {
  confirmed: boolean;
  homeMult: number;
  awayMult: number;
  homeAttackMult: number;
  awayAttackMult: number;
  homeDefenceMult: number;
  awayDefenceMult: number;
  homeDeltas: CxLineupPlayerDelta[];
  awayDeltas: CxLineupPlayerDelta[];
  summary: string;
};

export type LineupRatePlayer = {
  playerSmId: number;
  name: string;
  bucket: LineupBucket;
  minutes: number;
  xg: number;
  starts: number;
  startMinutes: number;
  benchApps: number;
  benchMinutes: number;
  xg90: number;
};

export type LineupHistoryAppearance = {
  playerSmId: number;
  name: string;
  bucket: LineupBucket;
  started: boolean;
  minutes: number;
  matchSmId: number;
};

export type PlayerMatchXgRow = {
  playerSmId: number;
  matchSmId: number;
  xg: number;
  minutes: number;
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roleFromBucket(bucket: LineupBucket): CxLineupPlayerDelta["role"] {
  if (bucket === "FWD") return "attack";
  if (bucket === "MID") return "midfield";
  if (bucket === "DEF") return "defence";
  if (bucket === "GK") return "goalkeeper";
  return "unknown";
}

export function shrinkXg90(rawXg90: number, minutes: number, prior: number): number {
  if (!(minutes > 0)) return prior;
  const weight = minutes / (minutes + LINEUP_SHRINK_MINUTES);
  const blended = weight * rawXg90 + (1 - weight) * prior;
  if (minutes < LINEUP_MINUTES_FLOOR) {
    const floorWeight = minutes / LINEUP_MINUTES_FLOOR;
    return floorWeight * blended + (1 - floorWeight) * prior;
  }
  return blended;
}

export function expectedStartMinutes(player: Pick<LineupRatePlayer, "starts" | "startMinutes">): number {
  if (player.starts <= 0) return DEFAULT_START_MINUTES;
  return clamp(player.startMinutes / player.starts, 60, 90);
}

export function expectedBenchMinutes(
  player: Pick<LineupRatePlayer, "benchApps" | "benchMinutes">
): number {
  if (player.benchApps <= 0) return 0;
  return clamp(player.benchMinutes / player.benchApps, 8, 32);
}

export function projectAttackXg(
  players: LineupRatePlayer[],
  minutesByPlayer: Map<number, number>
): number {
  let sum = 0;
  for (const player of players) {
    const minutes = minutesByPlayer.get(player.playerSmId) ?? 0;
    if (minutes <= 0) continue;
    sum += player.xg90 * (minutes / 90);
  }
  return sum;
}

function pickReplacement(
  missing: LineupRatePlayer,
  incoming: Array<{ playerSmId: number; bucket: LineupBucket; playerName?: string }>,
  used: Set<number>,
  byId: Map<number, LineupRatePlayer>
) {
  const open = incoming.filter((player) => !used.has(player.playerSmId));
  return (
    open.find((player) => (byId.get(player.playerSmId)?.bucket ?? player.bucket) === missing.bucket) ??
    open.find((player) => player.bucket === missing.bucket) ??
    open[0] ??
    null
  );
}

export function pickTypicalXi(players: LineupRatePlayer[]): LineupRatePlayer[] {
  const ranked = [...players].sort(
    (a, b) => b.starts - a.starts || b.minutes - a.minutes || a.name.localeCompare(b.name)
  );
  const gk = ranked.find((p) => p.bucket === "GK");
  const outfield = ranked.filter((p) => p.bucket !== "GK");
  const picked: LineupRatePlayer[] = [];
  if (gk) picked.push(gk);
  for (const player of outfield) {
    if (picked.length >= 11) break;
    picked.push(player);
  }
  return picked;
}

function assignMinutes(args: {
  squad: LineupRatePlayer[];
  starters: Array<{ playerSmId: number; bucket: LineupBucket }>;
  unavailable: Set<number>;
}): Map<number, number> {
  const minutes = new Map<number, number>();
  const starterIds = new Set(args.starters.map((p) => p.playerSmId));
  const byId = new Map(args.squad.map((p) => [p.playerSmId, p] as const));

  const missingSlots: LineupBucket[] = [];
  for (const starter of args.starters) {
    if (args.unavailable.has(starter.playerSmId)) {
      minutes.set(starter.playerSmId, 0);
      missingSlots.push(starter.bucket);
      continue;
    }
    const rate = byId.get(starter.playerSmId);
    minutes.set(starter.playerSmId, rate ? expectedStartMinutes(rate) : DEFAULT_START_MINUTES);
  }

  const unused = args.squad
    .filter((p) => !starterIds.has(p.playerSmId) && !args.unavailable.has(p.playerSmId))
    .sort((a, b) => b.starts - a.starts || b.xg90 - a.xg90);

  for (const bucket of missingSlots) {
    const replacement = unused.find((p) => p.bucket === bucket);
    if (!replacement) continue;
    minutes.set(replacement.playerSmId, expectedStartMinutes(replacement));
    starterIds.add(replacement.playerSmId);
    unused.splice(unused.indexOf(replacement), 1);
  }

  for (const player of args.squad) {
    if (minutes.has(player.playerSmId)) continue;
    if (args.unavailable.has(player.playerSmId)) {
      minutes.set(player.playerSmId, 0);
      continue;
    }
    minutes.set(player.playerSmId, expectedBenchMinutes(player));
  }
  return minutes;
}

export function defenceMultiplier(args: {
  squad: LineupRatePlayer[];
  starters: Array<{ playerSmId: number; bucket: LineupBucket }>;
  nMatches: number;
}): number {
  const starterIds = new Set(args.starters.map((p) => p.playerSmId));
  const gks = args.squad.filter((p) => p.bucket === "GK").sort((a, b) => b.starts - a.starts);
  const usualGk = gks[0] ?? null;
  const startingGk = args.starters.find((p) => p.bucket === "GK") ?? null;
  let mult = 1;
  if (usualGk && startingGk && startingGk.playerSmId !== usualGk.playerSmId) {
    mult *= 1.04;
  }

  const defFloor = Math.max(3, Math.round(args.nMatches * 0.45));
  const regularDefs = args.squad
    .filter((p) => p.bucket === "DEF" && p.starts >= defFloor)
    .sort((a, b) => b.starts - a.starts)
    .slice(0, 4);
  const missingDefs = regularDefs.filter((p) => !starterIds.has(p.playerSmId)).length;
  mult *= 1 + missingDefs * 0.015;
  return clamp(mult, LINEUP_DEFENCE_MIN, LINEUP_DEFENCE_MAX);
}

export function buildLineupRates(args: {
  history: LineupHistoryAppearance[];
  xgRows: PlayerMatchXgRow[];
}): { players: LineupRatePlayer[]; nMatches: number } {
  const matchIds = new Set(args.history.map((row) => row.matchSmId));
  const xgByPlayerMatch = new Map<string, number>();
  for (const row of args.xgRows) {
    xgByPlayerMatch.set(`${row.matchSmId}:${row.playerSmId}`, Number(row.xg) || 0);
  }

  const agg = new Map<
    number,
    {
      name: string;
      bucket: LineupBucket;
      minutes: number;
      xg: number;
      starts: number;
      startMinutes: number;
      benchApps: number;
      benchMinutes: number;
    }
  >();

  for (const row of args.history) {
    if (!(row.minutes > 0)) continue;
    const cur = agg.get(row.playerSmId) ?? {
      name: row.name,
      bucket: row.bucket,
      minutes: 0,
      xg: 0,
      starts: 0,
      startMinutes: 0,
      benchApps: 0,
      benchMinutes: 0,
    };
    cur.minutes += row.minutes;
    cur.xg += xgByPlayerMatch.get(`${row.matchSmId}:${row.playerSmId}`) ?? 0;
    if (row.started) {
      cur.starts += 1;
      cur.startMinutes += row.minutes;
    } else {
      cur.benchApps += 1;
      cur.benchMinutes += row.minutes;
    }
    if (row.name) cur.name = row.name;
    cur.bucket = row.bucket;
    agg.set(row.playerSmId, cur);
  }

  const bucketMinutes: Record<LineupBucket, { xg: number; minutes: number }> = {
    GK: { xg: 0, minutes: 0 },
    DEF: { xg: 0, minutes: 0 },
    MID: { xg: 0, minutes: 0 },
    FWD: { xg: 0, minutes: 0 },
  };
  for (const player of agg.values()) {
    if (player.minutes < LINEUP_MINUTES_FLOOR) continue;
    bucketMinutes[player.bucket].xg += player.xg;
    bucketMinutes[player.bucket].minutes += player.minutes;
  }
  const priors: Record<LineupBucket, number> = { ...POSITION_PRIORS };
  for (const bucket of Object.keys(priors) as LineupBucket[]) {
    const sample = bucketMinutes[bucket];
    if (sample.minutes >= LINEUP_MINUTES_FLOOR) {
      priors[bucket] = (sample.xg / sample.minutes) * 90;
    }
  }

  const players: LineupRatePlayer[] = [...agg.entries()].map(([playerSmId, player]) => {
    const raw = player.minutes > 0 ? (player.xg / player.minutes) * 90 : priors[player.bucket];
    return {
      playerSmId,
      ...player,
      xg90: shrinkXg90(raw, player.minutes, priors[player.bucket]),
    };
  });

  return { players, nMatches: matchIds.size };
}

export function computeSideLineupResidual(args: {
  squad: LineupRatePlayer[];
  starters: Array<{ playerSmId: number; bucket: LineupBucket; playerName?: string }>;
  unavailableIds?: Iterable<number>;
  nMatches: number;
}): {
  attackMult: number;
  defenceMult: number;
  deltas: CxLineupPlayerDelta[];
  baselineAttack: number;
  matchAttack: number;
} {
  const unavailable = new Set(args.unavailableIds ?? []);
  if (args.squad.length < 11 || args.starters.length !== 11 || args.nMatches < 3) {
    return { attackMult: 1, defenceMult: 1, deltas: [], baselineAttack: 0, matchAttack: 0 };
  }

  const availableTypical = pickTypicalXi(args.squad.filter((p) => !unavailable.has(p.playerSmId)));
  const usualXi = pickTypicalXi(args.squad);
  const baselineMinutes = assignMinutes({
    squad: args.squad,
    starters: availableTypical.map((p) => ({ playerSmId: p.playerSmId, bucket: p.bucket })),
    unavailable,
  });
  const matchMinutes = assignMinutes({
    squad: args.squad,
    starters: args.starters,
    unavailable,
  });
  const baselineAttack = projectAttackXg(args.squad, baselineMinutes);
  const matchAttack = projectAttackXg(args.squad, matchMinutes);
  const attackMult =
    baselineAttack > 0.05
      ? clamp(matchAttack / baselineAttack, LINEUP_ATTACK_MIN, LINEUP_ATTACK_MAX)
      : 1;
  const defenceMult = defenceMultiplier({
    squad: args.squad,
    starters: args.starters,
    nMatches: args.nMatches,
  });

  const usualIds = new Set(usualXi.map((p) => p.playerSmId));
  const starterIds = new Set(args.starters.map((p) => p.playerSmId));
  const byId = new Map(args.squad.map((p) => [p.playerSmId, p] as const));
  const deltas: CxLineupPlayerDelta[] = [];
  const incoming = args.starters.filter((player) => !usualIds.has(player.playerSmId));

  const usedReplacements = new Set<number>();
  for (const missing of usualXi) {
    if (starterIds.has(missing.playerSmId)) continue;
    const replacement = pickReplacement(missing, incoming, usedReplacements, byId);
    if (replacement) usedReplacements.add(replacement.playerSmId);
    const replacementRate = replacement ? byId.get(replacement.playerSmId) : null;
    const replacementName = replacement
      ? replacement.playerName ?? replacementRate?.name ?? null
      : null;
    const lost =
      missing.xg90 * (expectedStartMinutes(missing) / 90) -
      (replacementRate ? replacementRate.xg90 * (expectedStartMinutes(replacementRate) / 90) : 0);
    deltas.push({
      playerSmId: missing.playerSmId,
      name: missing.name,
      role: roleFromBucket(missing.bucket),
      impact: Number((-lost).toFixed(3)),
      replacementSmId: replacement?.playerSmId ?? null,
      replacementName,
      note: replacementName
        ? `${missing.name} out, ${replacementName} starts`
        : `${missing.name} out`,
    });
  }

  deltas.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));
  return {
    attackMult,
    defenceMult,
    deltas: deltas.slice(0, 5),
    baselineAttack,
    matchAttack,
  };
}

function holdImpact(summary: string): CxLineupImpact {
  return {
    confirmed: false,
    homeMult: 1,
    awayMult: 1,
    homeAttackMult: 1,
    awayAttackMult: 1,
    homeDefenceMult: 1,
    awayDefenceMult: 1,
    homeDeltas: [],
    awayDeltas: [],
    summary,
  };
}

async function fetchAll<T>(
  run: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 8000; from += 1000) {
    const page = await run(from, from + 999);
    if (page.error) throw new Error(page.error.message);
    out.push(...(page.data ?? []));
    if (!page.data || page.data.length < 1000) break;
  }
  return out;
}

async function loadSeasonCoverage(client: Client, seasonId: number): Promise<number | null> {
  try {
    const { data } = await client
      .from("glpm_player_xg_coverage")
      .select("coverage")
      .eq("season_id", seasonId)
      .maybeSingle();
    return data?.coverage != null ? Number(data.coverage) : null;
  } catch {
    return null;
  }
}

async function loadTeamHistory(
  client: Client,
  teamSmId: number,
  seasonId: number,
  beforeKickoffIso: string | null,
  excludeMatchSmId: number | null
): Promise<LineupHistoryAppearance[]> {
  const rows = await fetchAll<{
    player_sm_id: number;
    player_name: string | null;
    position_bucket: string | null;
    started: boolean;
    minutes: number | null;
    match_sm_id: number;
    kickoff_at: string | null;
  }>((from, to) => {
    let q = client
      .from("glpm_match_lineup_history")
      .select("player_sm_id,player_name,position_bucket,started,minutes,match_sm_id,kickoff_at")
      .eq("team_sm_id", teamSmId)
      .eq("season_id", seasonId)
      .range(from, to);
    if (beforeKickoffIso) q = q.lt("kickoff_at", beforeKickoffIso);
    return q;
  });

  const out: LineupHistoryAppearance[] = [];
  for (const row of rows) {
    if (excludeMatchSmId != null && row.match_sm_id === excludeMatchSmId) continue;
    const bucket = row.position_bucket;
    if (bucket !== "GK" && bucket !== "DEF" && bucket !== "MID" && bucket !== "FWD") continue;
    out.push({
      playerSmId: row.player_sm_id,
      name: row.player_name ?? `Player ${row.player_sm_id}`,
      bucket,
      started: Boolean(row.started),
      minutes: Number(row.minutes ?? 0),
      matchSmId: row.match_sm_id,
    });
  }
  return out;
}

async function loadTeamPlayerXg(
  client: Client,
  teamSmId: number,
  seasonId: number,
  allowedMatchIds: Set<number>
): Promise<PlayerMatchXgRow[]> {
  const rows = await fetchAll<{
    player_sm_id: number;
    match_sm_id: number;
    xg: number | null;
    minutes: number | null;
  }>((from, to) =>
    client
      .from("glpm_player_match_xg")
      .select("player_sm_id,match_sm_id,xg,minutes")
      .eq("team_sm_id", teamSmId)
      .eq("season_id", seasonId)
      .range(from, to)
  );
  return rows
    .filter((row) => allowedMatchIds.has(row.match_sm_id))
    .map((row) => ({
      playerSmId: row.player_sm_id,
      matchSmId: row.match_sm_id,
      xg: Number(row.xg ?? 0),
      minutes: Number(row.minutes ?? 0),
    }));
}

function xiStarters(xi: ResolvedXi): Array<ResolvedXiPlayer> {
  return xi.players;
}

function sourceSummary(homeXi: ResolvedXi, awayXi: ResolvedXi): string {
  return `${homeXi.sourceLabel} / ${awayXi.sourceLabel}`;
}

export async function computeCxLineupImpact(
  client: Client,
  opts: {
    homeTeamSmId: number;
    awayTeamSmId: number;
    seasonId: number;
    matchSmId?: number | null;
    beforeKickoffIso?: string | null;
    homeXi?: ResolvedXi | null;
    awayXi?: ResolvedXi | null;
    lineupEligible?: boolean;
  }
): Promise<CxLineupImpact> {
  const homeXi = opts.homeXi ?? null;
  const awayXi = opts.awayXi ?? null;
  const eligible =
    opts.lineupEligible ?? (isPreferredCxXi(homeXi) && isPreferredCxXi(awayXi));

  if (!eligible || !homeXi || !awayXi) {
    return holdImpact(
      "Preferred CX XI is missing, so the lineup multiplier stays at 1.000. The pitch may still show the next available XI."
    );
  }

  const coverage = await loadSeasonCoverage(client, opts.seasonId);
  if (coverage == null || coverage < LINEUP_COVERAGE_MIN) {
    return holdImpact(
      "Player xG coverage is too low for a lineup adjustment, so the multiplier stays at 1.000."
    );
  }

  try {
    const [homeHistory, awayHistory, homeAvailability, awayAvailability] = await Promise.all([
      loadTeamHistory(
        client,
        opts.homeTeamSmId,
        opts.seasonId,
        opts.beforeKickoffIso ?? null,
        opts.matchSmId ?? null
      ),
      loadTeamHistory(
        client,
        opts.awayTeamSmId,
        opts.seasonId,
        opts.beforeKickoffIso ?? null,
        opts.matchSmId ?? null
      ),
      loadTeamAvailability(client, opts.homeTeamSmId, opts.matchSmId),
      loadTeamAvailability(client, opts.awayTeamSmId, opts.matchSmId),
    ]);

    const homeMatchIds = new Set(homeHistory.map((row) => row.matchSmId));
    const awayMatchIds = new Set(awayHistory.map((row) => row.matchSmId));
    const [homeXg, awayXg] = await Promise.all([
      loadTeamPlayerXg(client, opts.homeTeamSmId, opts.seasonId, homeMatchIds),
      loadTeamPlayerXg(client, opts.awayTeamSmId, opts.seasonId, awayMatchIds),
    ]);

    const homeRates = buildLineupRates({ history: homeHistory, xgRows: homeXg });
    const awayRates = buildLineupRates({ history: awayHistory, xgRows: awayXg });
    const home = computeSideLineupResidual({
      squad: homeRates.players,
      starters: xiStarters(homeXi),
      unavailableIds: unavailablePlayerIds(homeAvailability),
      nMatches: homeRates.nMatches,
    });
    const away = computeSideLineupResidual({
      squad: awayRates.players,
      starters: xiStarters(awayXi),
      unavailableIds: unavailablePlayerIds(awayAvailability),
      nMatches: awayRates.nMatches,
    });

    const homeMult = home.attackMult * away.defenceMult;
    const awayMult = away.attackMult * home.defenceMult;
    const notes = [
      `CX lineup uses ${sourceSummary(homeXi, awayXi)}.`,
      `Home attack x${home.attackMult.toFixed(3)}, away defence x${away.defenceMult.toFixed(3)}.`,
      `Away attack x${away.attackMult.toFixed(3)}, home defence x${home.defenceMult.toFixed(3)}.`,
    ];
    const deltaNotes = [...home.deltas, ...away.deltas].slice(0, 3).map((d) => d.note);
    if (deltaNotes.length) notes.push(deltaNotes.join(". "));

    return {
      confirmed: true,
      homeMult,
      awayMult,
      homeAttackMult: home.attackMult,
      awayAttackMult: away.attackMult,
      homeDefenceMult: home.defenceMult,
      awayDefenceMult: away.defenceMult,
      homeDeltas: home.deltas,
      awayDeltas: away.deltas,
      summary: notes.join(" "),
    };
  } catch {
    return holdImpact("Lineup player-xG inputs were unavailable, so the multiplier stays at 1.000.");
  }
}
