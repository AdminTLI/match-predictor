import {
  passesAdminLane,
  type AdminReliabilityMin,
} from "@/lib/admin/reliability-lane";
import {
  adminWindowRange,
  settledAtInAdminWindow,
  type AdminWindow,
} from "@/lib/admin/windows";
import {
  benchmarkServiceClient,
  type PlatformBenchmarkPickRow,
} from "@/lib/benchmark/db";
import { adminServiceClient } from "@/lib/admin/db";
import { GLPM_LEAGUE_META } from "@/lib/glpm/live-scores/league-meta";

export type ClvBreakdownRow = {
  key: string;
  label: string;
  n: number;
  covered: number;
  meanClv: number | null;
  beatClosePct: number | null;
};

export type ClvSummaryPayload = {
  window: AdminWindow;
  reliabilityMin: AdminReliabilityMin;
  from: string | null;
  to: string;
  n: number;
  covered: number;
  coveragePct: number | null;
  meanClv: number | null;
  beatClosePct: number | null;
  byLeague: ClvBreakdownRow[];
  byFamily: ClvBreakdownRow[];
};

type PickRow = Pick<
  PlatformBenchmarkPickRow,
  | "match_sm_id"
  | "league_sm_id"
  | "family"
  | "market_key"
  | "market_label"
  | "book_odds"
  | "kickoff_at"
  | "settled_at"
  | "status"
  | "ovr_score"
  | "reliability_score"
  | "row_id"
>;

function leagueLabel(id: number | null): string {
  if (id == null) return "Unknown";
  return GLPM_LEAGUE_META[id]?.name ?? `League ${id}`;
}

/**
 * CLV ≈ closing decimal odds / taken odds - 1, using last snapshot before kickoff.
 * Positive means you got a better price than close.
 */
export function computeClv(takenOdds: number, closeOdds: number): number | null {
  if (!Number.isFinite(takenOdds) || takenOdds <= 1) return null;
  if (!Number.isFinite(closeOdds) || closeOdds <= 1) return null;
  return closeOdds / takenOdds - 1;
}

function summarize(
  rows: Array<{ key: string; label: string; clv: number | null }>
): ClvBreakdownRow[] {
  const by = new Map<
    string,
    { label: string; n: number; covered: number; sum: number; beats: number }
  >();
  for (const row of rows) {
    const acc = by.get(row.key) ?? {
      label: row.label,
      n: 0,
      covered: 0,
      sum: 0,
      beats: 0,
    };
    acc.n += 1;
    if (row.clv != null) {
      acc.covered += 1;
      acc.sum += row.clv;
      if (row.clv > 0) acc.beats += 1;
    }
    by.set(row.key, acc);
  }
  return [...by.entries()]
    .map(([key, acc]) => ({
      key,
      label: acc.label,
      n: acc.n,
      covered: acc.covered,
      meanClv: acc.covered > 0 ? acc.sum / acc.covered : null,
      beatClosePct: acc.covered > 0 ? acc.beats / acc.covered : null,
    }))
    .sort((a, b) => b.n - a.n);
}

export async function loadClvSummary(input: {
  window: AdminWindow;
  reliabilityMin: AdminReliabilityMin;
  now?: Date;
}): Promise<ClvSummaryPayload> {
  const range = adminWindowRange(input.window, input.now ?? new Date());
  const platformClient = benchmarkServiceClient();
  const oddsClient = adminServiceClient();
  if (!platformClient || !oddsClient) {
    throw new Error("Database is not configured.");
  }

  const { data, error } = await platformClient
    .from("platform_benchmark_picks")
    .select(
      "match_sm_id,league_sm_id,family,market_key,market_label,book_odds,kickoff_at,settled_at,status,ovr_score,reliability_score,row_id"
    )
    .eq("status", "settled")
    .gte("ovr_score", 70)
    .gte("reliability_score", input.reliabilityMin);

  if (error) throw new Error(error.message);

  const picks = ((data ?? []) as PickRow[]).filter(
    (r) =>
      passesAdminLane(r, input.reliabilityMin) &&
      settledAtInAdminWindow(r.settled_at, range.fromIso, range.toIso)
  );

  const matchIds = [...new Set(picks.map((p) => p.match_sm_id))];
  const closeByMatch = new Map<number, Map<string, number>>();

  for (let i = 0; i < matchIds.length; i += 100) {
    const chunk = matchIds.slice(i, i + 100);
    if (!chunk.length) continue;
    const { data: snaps, error: sErr } = await oddsClient
      .from("glpm_odds_snapshots")
      .select("match_sm_id,captured_at,decimal_odds,market_key,selection")
      .in("match_sm_id", chunk)
      .not("decimal_odds", "is", null)
      .order("captured_at", { ascending: false })
      .limit(5000);
    if (sErr) throw new Error(sErr.message);

    const kickoffByPick = new Map(
      picks.map((p) => [p.match_sm_id, p.kickoff_at] as const)
    );

    for (const snap of (snaps ?? []) as Array<{
      match_sm_id: number;
      captured_at: string;
      decimal_odds: number;
      market_key: string | null;
      selection: string | null;
    }>) {
      const kickoff = kickoffByPick.get(snap.match_sm_id);
      if (!kickoff) continue;
      if (snap.captured_at > kickoff) continue;
      const key = `${snap.market_key ?? ""}|${snap.selection ?? ""}`;
      const byKey = closeByMatch.get(snap.match_sm_id) ?? new Map();
      if (!byKey.has(key)) {
        byKey.set(key, Number(snap.decimal_odds));
        closeByMatch.set(snap.match_sm_id, byKey);
      }
    }
  }

  const scored: Array<{
    key: string;
    label: string;
    familyKey: string;
    familyLabel: string;
    clv: number | null;
  }> = [];

  for (const pick of picks) {
    const byKey = closeByMatch.get(pick.match_sm_id);
    let close: number | null = null;
    if (byKey && byKey.size) {
      // Prefer exact market_key match; else first available close for the match.
      const preferred = pick.market_key
        ? [...byKey.entries()].find(([k]) => k.startsWith(`${pick.market_key}|`))
        : null;
      close = preferred?.[1] ?? [...byKey.values()][0] ?? null;
    }
    const clv =
      close != null ? computeClv(Number(pick.book_odds), close) : null;
    scored.push({
      key: String(pick.league_sm_id ?? "unknown"),
      label: leagueLabel(pick.league_sm_id),
      familyKey: pick.family || pick.market_label || "other",
      familyLabel: pick.family || pick.market_label || "other",
      clv,
    });
  }

  const covered = scored.filter((s) => s.clv != null);
  const meanClv =
    covered.length > 0
      ? covered.reduce((s, r) => s + (r.clv as number), 0) / covered.length
      : null;
  const beats = covered.filter((s) => (s.clv as number) > 0).length;

  return {
    window: input.window,
    reliabilityMin: input.reliabilityMin,
    from: range.fromIso,
    to: range.toIso,
    n: scored.length,
    covered: covered.length,
    coveragePct: scored.length > 0 ? covered.length / scored.length : null,
    meanClv,
    beatClosePct: covered.length > 0 ? beats / covered.length : null,
    byLeague: summarize(
      scored.map((s) => ({ key: s.key, label: s.label, clv: s.clv }))
    ),
    byFamily: summarize(
      scored.map((s) => ({
        key: s.familyKey,
        label: s.familyLabel,
        clv: s.clv,
      }))
    ),
  };
}
