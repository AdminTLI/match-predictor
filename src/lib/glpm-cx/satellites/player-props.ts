/**
 * Satellite player shots / SoT / xG / xA props from stored player match rows.
 * Minutes-weighted rates scaled to expected minutes (75). Labeled satellite only.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";

type Client = SupabaseClient<Database>;

const TOP_PLAYERS = 8;
const EXPECTED_MINUTES = 75;
/** Typical shots-on-target share when SoT is not stored on player rows. */
const SOT_SHARE = 0.35;

export type CxPlayerPropMarket = "shots" | "shots_on_target" | "xg" | "xa";

export type CxPlayerPropLine = {
  playerSmId: number;
  playerName: string;
  teamSmId: number;
  side: "home" | "away";
  market: CxPlayerPropMarket;
  expected: number;
  expectedMinutes: number;
  pOver05: number;
  pOver15: number;
  pOver25: number;
  source: "satellite";
};

export type CxPlayerPropsEstimate = {
  lines: CxPlayerPropLine[];
  source: "satellite_v1";
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/**
 * Poisson P(X > line) via cumulative 1 - F(floor(line)).
 * Works for half-lines (0.5, 20.5, …): floor(line) is the last integer still under.
 */
export function poissonOverProb(lambda: number, line: number): number {
  const lam = Math.max(0, lambda);
  if (lam <= 0) return 0;
  const kMax = Math.floor(line);
  // P(X >= kMax + 1) = 1 - sum_{k=0..kMax} e^{-λ} λ^k / k!
  let term = Math.exp(-lam);
  let cdf = term;
  for (let k = 1; k <= kMax; k++) {
    term *= lam / k;
    cdf += term;
  }
  return clamp01(1 - cdf);
}

type PlayerAgg = {
  playerSmId: number;
  minutes: number;
  shots: number;
  xg: number;
  xa: number | null;
};

function numeric(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function xaFromUnknown(value: unknown): number | null {
  if (!value || typeof value !== "object") return null;
  const rec = value as Record<string, unknown>;
  for (const key of ["xa", "xA", "expected_assists", "expectedAssists", "EXPECTED_ASSISTS"]) {
    const parsed = numeric(rec[key]);
    if (parsed != null) return parsed;
  }
  return null;
}

async function seasonPlayerShotAggs(
  client: Client,
  teamSmId: number,
  seasonId: number | null | undefined,
  starterIds?: number[]
): Promise<PlayerAgg[]> {
  const matchQuery =
    seasonId != null
      ? client.from("glpm_matches").select("sm_id").eq("season_id", seasonId).limit(400)
      : client
          .from("glpm_matches")
          .select("sm_id")
          .or(`home_team_sm_id.eq.${teamSmId},away_team_sm_id.eq.${teamSmId}`)
          .limit(400);

  const { data: matches } = await matchQuery;
  const matchIds = (matches ?? []).map((m) => m.sm_id);
  if (!matchIds.length) return [];

  const wanted = starterIds?.length ? new Set(starterIds) : null;

  const { data: rows } = await client
    .from("glpm_match_player_stats")
    .select("player_sm_id,minutes_played,shots,xg,is_goalkeeper,payload")
    .eq("team_sm_id", teamSmId)
    .in("match_sm_id", matchIds.slice(0, 400));

  const map = new Map<number, PlayerAgg>();
  for (const row of rows ?? []) {
    if (row.player_sm_id == null) continue;
    if (row.is_goalkeeper === true) continue;
    if (wanted && !wanted.has(row.player_sm_id)) continue;
    const cur = map.get(row.player_sm_id) ?? {
      playerSmId: row.player_sm_id,
      minutes: 0,
      shots: 0,
      xg: 0,
      xa: null,
    };
    cur.minutes += Number(row.minutes_played ?? 0);
    cur.shots += Number(row.shots ?? 0);
    cur.xg += Number(row.xg ?? 0);
    const payloadXa = xaFromUnknown(row.payload);
    if (payloadXa != null) cur.xa = (cur.xa ?? 0) + payloadXa;
    map.set(row.player_sm_id, cur);
  }

  const xgQuery = client
    .from("glpm_player_match_xg")
    .select("*")
    .eq("team_sm_id", teamSmId)
    .in("match_sm_id", matchIds.slice(0, 400));
  const { data: xgRows } = seasonId != null ? await xgQuery.eq("season_id", seasonId) : await xgQuery;

  for (const row of xgRows ?? []) {
    const rec = row as typeof row & { xa?: unknown; payload?: unknown };
    if (wanted && !wanted.has(rec.player_sm_id)) continue;
    const cur = map.get(rec.player_sm_id) ?? {
      playerSmId: rec.player_sm_id,
      minutes: 0,
      shots: 0,
      xg: 0,
      xa: null,
    };
    if (cur.minutes <= 0) cur.minutes += Number(rec.minutes ?? 0);
    if (cur.xg <= 0) cur.xg += Number(rec.xg ?? 0);
    const xa = numeric(rec.xa) ?? xaFromUnknown(rec.payload);
    if (xa != null) cur.xa = (cur.xa ?? 0) + xa;
    map.set(rec.player_sm_id, cur);
  }

  if (wanted) {
    for (const id of wanted) {
      if (!map.has(id)) {
        map.set(id, { playerSmId: id, minutes: 0, shots: 0, xg: 0, xa: null });
      }
    }
    return [...map.values()].sort((a, b) => b.minutes - a.minutes);
  }

  return [...map.values()]
    .filter((p) => p.minutes >= 90)
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, TOP_PLAYERS);
}

function linesForPlayer(
  agg: PlayerAgg,
  name: string,
  teamSmId: number,
  side: "home" | "away"
): CxPlayerPropLine[] {
  const minutes = agg.minutes > 0 ? agg.minutes : EXPECTED_MINUTES;
  const per90 = (total: number) => (minutes > 0 ? (total / minutes) * 90 : 0);
  const expectedShots = Math.max(0, per90(agg.shots) * (EXPECTED_MINUTES / 90));
  const expectedSot = expectedShots * SOT_SHARE;
  const expectedXg = Math.max(0, per90(agg.xg) * (EXPECTED_MINUTES / 90));

  const mk = (market: CxPlayerPropMarket, expected: number): CxPlayerPropLine => ({
    playerSmId: agg.playerSmId,
    playerName: name,
    teamSmId,
    side,
    market,
    expected: round3(expected),
    expectedMinutes: EXPECTED_MINUTES,
    pOver05: round3(poissonOverProb(expected, 0.5)),
    pOver15: round3(poissonOverProb(expected, 1.5)),
    pOver25: round3(poissonOverProb(expected, 2.5)),
    source: "satellite",
  });

  const lines = [mk("shots", expectedShots), mk("shots_on_target", expectedSot), mk("xg", expectedXg)];
  if (agg.xa != null) {
    lines.push(mk("xa", Math.max(0, per90(agg.xa) * (EXPECTED_MINUTES / 90))));
  }
  return lines;
}

export async function estimatePlayerProps(
  client: Client,
  opts: {
    homeTeamSmId: number;
    awayTeamSmId: number;
    seasonId?: number | null;
    homeStarterIds?: number[];
    awayStarterIds?: number[];
  }
): Promise<CxPlayerPropsEstimate> {
  const [homeAggs, awayAggs] = await Promise.all([
    seasonPlayerShotAggs(client, opts.homeTeamSmId, opts.seasonId, opts.homeStarterIds),
    seasonPlayerShotAggs(client, opts.awayTeamSmId, opts.seasonId, opts.awayStarterIds),
  ]);

  const ids = [...homeAggs, ...awayAggs].map((p) => p.playerSmId);
  const nameById = new Map<number, string>();
  if (ids.length) {
    const { data: players } = await client
      .from("glpm_players")
      .select("sm_id,short_name,first_name,last_name")
      .in("sm_id", ids);
    for (const p of players ?? []) {
      const composed = [p.first_name, p.last_name].filter(Boolean).join(" ").trim();
      const label = (p.short_name ?? composed).trim();
      if (label) nameById.set(p.sm_id, label);
    }
  }

  const lines: CxPlayerPropLine[] = [];
  for (const agg of homeAggs) {
    lines.push(
      ...linesForPlayer(
        agg,
        nameById.get(agg.playerSmId) ?? `Player ${agg.playerSmId}`,
        opts.homeTeamSmId,
        "home"
      )
    );
  }
  for (const agg of awayAggs) {
    lines.push(
      ...linesForPlayer(
        agg,
        nameById.get(agg.playerSmId) ?? `Player ${agg.playerSmId}`,
        opts.awayTeamSmId,
        "away"
      )
    );
  }

  return { lines, source: "satellite_v1" };
}
