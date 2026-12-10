import { adminServiceClient } from "@/lib/admin/db";

export const ODDS_CURVE_FAMILIES = ["1x2", "ou", "btts", "all"] as const;
export type OddsCurveFamily = (typeof ODDS_CURVE_FAMILIES)[number];

export type OddsWeekCurvePoint = {
  /** Hours before kickoff bucket center (negative = after). */
  hoursToKickoff: number;
  avgOdds: number;
  n: number;
};

export type OddsWeekCurvePayload = {
  generatedAt: string;
  windowHours: number;
  family: OddsCurveFamily;
  points: OddsWeekCurvePoint[];
};

function inferFamily(marketKey: string | null, selection: string | null): string {
  const blob = `${marketKey ?? ""} ${selection ?? ""}`.toLowerCase();
  if (blob.includes("btts") || blob.includes("both teams")) return "btts";
  if (
    blob.includes("over") ||
    blob.includes("under") ||
    blob.includes("ou_") ||
    blob.includes("total")
  ) {
    return "ou";
  }
  if (
    blob.includes("1x2") ||
    blob.includes("match_result") ||
    blob.includes("home") ||
    blob.includes("away") ||
    blob.includes("draw") ||
    selection === "1" ||
    selection === "X" ||
    selection === "2"
  ) {
    return "1x2";
  }
  return "other";
}

function bucketHours(hours: number): number {
  // 3-hour buckets from -168..24
  return Math.round(hours / 3) * 3;
}

export function parseOddsCurveFamily(
  raw: string | null | undefined
): OddsCurveFamily {
  if (raw && (ODDS_CURVE_FAMILIES as readonly string[]).includes(raw)) {
    return raw as OddsCurveFamily;
  }
  return "all";
}

/**
 * Average decimal odds by hours-to-kickoff using glpm_odds_snapshots joined to match kickoffs.
 */
export async function loadOddsWeekCurve(options?: {
  windowHours?: number;
  family?: OddsCurveFamily;
}): Promise<OddsWeekCurvePayload> {
  const windowHours = options?.windowHours ?? 168;
  const family = options?.family ?? "all";
  const client = adminServiceClient();
  if (!client) throw new Error("Database is not configured.");

  const since = new Date(
    Date.now() - windowHours * 60 * 60 * 1000
  ).toISOString();

  const { data: snaps, error } = await client
    .from("glpm_odds_snapshots")
    .select(
      "captured_at,decimal_odds,market_key,selection,match_sm_id,commence_time"
    )
    .gte("captured_at", since)
    .not("decimal_odds", "is", null)
    .limit(20000);

  if (error) throw new Error(error.message);

  type Snap = {
    captured_at: string;
    decimal_odds: number;
    market_key: string | null;
    selection: string | null;
    match_sm_id: number | null;
    commence_time: string | null;
  };

  const rows = (snaps ?? []) as Snap[];
  const matchIds = [
    ...new Set(
      rows
        .map((r) => r.match_sm_id)
        .filter((id): id is number => id != null && Number.isFinite(id))
    ),
  ];

  const kickoffByMatch = new Map<number, string>();
  for (let i = 0; i < matchIds.length; i += 200) {
    const chunk = matchIds.slice(i, i + 200);
    if (!chunk.length) continue;
    const { data: matches, error: mErr } = await client
      .from("glpm_matches")
      .select("sm_id,kickoff_at")
      .in("sm_id", chunk);
    if (mErr) throw new Error(mErr.message);
    for (const m of (matches ?? []) as Array<{
      sm_id: number;
      kickoff_at: string | null;
    }>) {
      if (m.kickoff_at) kickoffByMatch.set(m.sm_id, m.kickoff_at);
    }
  }

  const buckets = new Map<number, { sum: number; n: number }>();

  for (const row of rows) {
    const odds = Number(row.decimal_odds);
    if (!Number.isFinite(odds) || odds <= 1) continue;
    const fam = inferFamily(row.market_key, row.selection);
    if (family !== "all" && fam !== family) continue;

    const kickoffIso =
      (row.match_sm_id != null
        ? kickoffByMatch.get(row.match_sm_id)
        : null) ?? row.commence_time;
    if (!kickoffIso) continue;
    const kickMs = Date.parse(kickoffIso);
    const capMs = Date.parse(row.captured_at);
    if (!Number.isFinite(kickMs) || !Number.isFinite(capMs)) continue;

    const hoursToKickoff = (kickMs - capMs) / (60 * 60 * 1000);
    if (hoursToKickoff < -6 || hoursToKickoff > windowHours) continue;
    const b = bucketHours(hoursToKickoff);
    const acc = buckets.get(b) ?? { sum: 0, n: 0 };
    acc.sum += odds;
    acc.n += 1;
    buckets.set(b, acc);
  }

  const points: OddsWeekCurvePoint[] = [...buckets.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([hoursToKickoff, acc]) => ({
      hoursToKickoff,
      avgOdds: acc.sum / acc.n,
      n: acc.n,
    }));

  return {
    generatedAt: new Date().toISOString(),
    windowHours,
    family,
    points,
  };
}
