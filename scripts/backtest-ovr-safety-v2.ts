/**
 * Offline hit-rate backtest: current OVR/Safety vs Value/Reliability (score-v2).
 *
 * Usage: npx tsx scripts/backtest-ovr-safety-v2.ts
 *        npx tsx scripts/backtest-ovr-safety-v2.ts --league 8
 *
 * Writes data/glpm/backtests/ovr-safety-v2-latest.json
 */
import fs from "fs";
import path from "path";
import { GLPM_HOME_LEAGUE_IDS } from "../src/lib/glpm/glpm-calibration-config";
import { GLPM_LEAGUE_META } from "../src/lib/glpm/live-scores/league-meta";
import { fetchAllRows } from "../src/lib/nations-league/fetch-all-rows";
import { tryCreateServiceClient } from "../src/lib/supabase";
import { valueRowIdToMarketKey } from "../src/lib/value-opportunities/confidence-layer";
import { computeOvrSafety } from "../src/lib/value-opportunities/ovr-safety";
import {
  computeReliabilityScore,
  computeValueScore,
} from "../src/lib/value-opportunities/score-v2";
import {
  buildWalkForwardDayBuckets,
  extractBacktestEvalRows,
  lookupConfidenceAsOf,
  marketFamilyFromKey,
  type BacktestEvalRow,
} from "../src/lib/value-opportunities/walkforward-confidence";
import {
  buildPreMatchOddsIndex,
  type MatchJoinTarget,
  type OddsSnapshotRow,
} from "../src/lib/value-opportunities/odds-join";

// Prefer shared odds-join (fuzzy match_sm_id + Toto/Pinnacle book rules).

const THRESHOLDS = [60, 70, 80] as const;

type HitAgg = { n: number; hits: number };

type ScoredRow = {
  leagueSmId: number;
  matchSmId: number;
  matchDate: string;
  marketKey: string;
  family: string;
  hit: boolean;
  modelProb: number;
  bookOdds: number | null;
  safetyScore: number;
  ovrScore: number | null;
  reliabilityScore: number;
  valueScore: number | null;
  hasOdds: boolean;
};

type FilterSpec = {
  id: string;
  label: string;
  oddsRequired: boolean;
  pred: (r: ScoredRow) => boolean;
};

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const [key, ...rest] = t.split("=");
    const val = rest.join("=").trim().replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

function emptyAgg(): HitAgg {
  return { n: 0, hits: 0 };
}

function addHit(agg: HitAgg, hit: boolean) {
  agg.n += 1;
  if (hit) agg.hits += 1;
}

function ratePct(agg: HitAgg): number | null {
  if (agg.n <= 0) return null;
  return Math.round((agg.hits / agg.n) * 1000) / 10;
}

function formatAgg(agg: HitAgg): string {
  const r = ratePct(agg);
  if (r == null) return "n=0";
  return `n=${agg.n} hits=${agg.hits} hitRate=${r}%`;
}

function parseLeagueArg(): number | null {
  const idx = process.argv.indexOf("--league");
  if (idx < 0) return null;
  const raw = process.argv[idx + 1];
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** Latest pre-match decimal odds per match+marketKey. */
function buildOddsIndex(
  snapshots: Array<{
    match_sm_id: number | null;
    selection: string;
    decimal_odds: number;
    captured_at: string;
  }>,
  matchDateById: Map<number, string>
): Map<string, number> {
  type Cand = { odds: number; capturedAt: string };
  const best = new Map<string, Cand>();

  for (const snap of snapshots) {
    const matchSmId = snap.match_sm_id;
    if (matchSmId == null || !Number.isFinite(matchSmId)) continue;
    const marketKey = valueRowIdToMarketKey(String(snap.selection ?? ""));
    if (!marketKey) continue;
    const odds = Number(snap.decimal_odds);
    if (!Number.isFinite(odds) || odds <= 1) continue;
    const capturedAt = String(snap.captured_at ?? "");
    if (!capturedAt) continue;

    const matchDate = matchDateById.get(matchSmId);
    if (!matchDate) continue;
    // Keep captures on or before match calendar day (UTC date prefix).
    const captureDay = capturedAt.slice(0, 10);
    if (captureDay > matchDate) continue;

    const key = `${matchSmId}|${marketKey}`;
    const prev = best.get(key);
    if (!prev || capturedAt > prev.capturedAt) {
      best.set(key, { odds, capturedAt });
    }
  }

  const out = new Map<string, number>();
  for (const [key, cand] of best) out.set(key, cand.odds);
  return out;
}

function scoreLeagueRows(
  rows: BacktestEvalRow[],
  oddsIndex: Map<string, number>
): ScoredRow[] {
  const buckets = buildWalkForwardDayBuckets(rows);
  const scored: ScoredRow[] = [];

  for (const bucket of buckets) {
    for (const row of bucket.rows) {
      const confidence = lookupConfidenceAsOf(
        row.marketKey,
        row.predictedProb,
        bucket.layer
      );
      const bookOdds =
        oddsIndex.get(`${row.matchSmId}|${row.marketKey}`) ?? null;
      const baseline = computeOvrSafety({
        modelProb: row.predictedProb,
        bookOdds,
      });
      const reliability = computeReliabilityScore(confidence);
      const value = computeValueScore({
        modelProb: row.predictedProb,
        bookOdds,
        confidence,
      });

      scored.push({
        leagueSmId: row.leagueSmId,
        matchSmId: row.matchSmId,
        matchDate: String(row.matchDate),
        marketKey: row.marketKey,
        family: marketFamilyFromKey(row.marketKey),
        hit: row.hit,
        modelProb: row.predictedProb,
        bookOdds,
        safetyScore: baseline.safetyScore,
        ovrScore: baseline.ovrScore,
        reliabilityScore: reliability.reliabilityScore,
        valueScore: value.valueScore,
        hasOdds: bookOdds != null,
      });
    }
  }

  return scored;
}

function buildFilters(): FilterSpec[] {
  const filters: FilterSpec[] = [];

  for (const t of THRESHOLDS) {
    filters.push({
      id: `safety_ge_${t}`,
      label: `Safety≥${t}`,
      oddsRequired: false,
      pred: (r) => r.safetyScore >= t,
    });
    filters.push({
      id: `reliability_ge_${t}`,
      label: `Reliability≥${t}`,
      oddsRequired: false,
      pred: (r) => r.reliabilityScore >= t,
    });
    filters.push({
      id: `ovr_ge_${t}`,
      label: `OVR≥${t}`,
      oddsRequired: true,
      pred: (r) => r.ovrScore != null && r.ovrScore >= t,
    });
    filters.push({
      id: `value_ge_${t}`,
      label: `Value≥${t}`,
      oddsRequired: true,
      pred: (r) => r.valueScore != null && r.valueScore >= t,
    });
    filters.push({
      id: `ovr_safety_ge_${t}`,
      label: `OVR≥${t} & Safety≥${t}`,
      oddsRequired: true,
      pred: (r) =>
        r.ovrScore != null && r.ovrScore >= t && r.safetyScore >= t,
    });
    filters.push({
      id: `value_reliability_ge_${t}`,
      label: `Value≥${t} & Reliability≥${t}`,
      oddsRequired: true,
      pred: (r) =>
        r.valueScore != null &&
        r.valueScore >= t &&
        r.reliabilityScore >= t,
    });
  }

  return filters;
}

function aggregate(
  rows: ScoredRow[],
  filters: FilterSpec[],
  opts?: { oddsOnly?: boolean }
): Record<string, HitAgg> {
  const out: Record<string, HitAgg> = {};
  for (const f of filters) out[f.id] = emptyAgg();

  for (const row of rows) {
    if (opts?.oddsOnly && !row.hasOdds) continue;
    for (const f of filters) {
      if (f.oddsRequired && !row.hasOdds) continue;
      if (f.pred(row)) addHit(out[f.id]!, row.hit);
    }
  }
  return out;
}

function groupBy<T>(rows: T[], keyFn: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = keyFn(r);
    const list = m.get(k) ?? [];
    list.push(r);
    m.set(k, list);
  }
  return m;
}

function decideGoNoGo(report: {
  full: Record<string, HitAgg>;
  odds: Record<string, HitAgg>;
  oddsJoined: number;
  totalRows: number;
}): string[] {
  const lines: string[] = [];
  const s70 = report.full.safety_ge_70!;
  const r70 = report.full.reliability_ge_70!;
  const baseCombo = report.odds.ovr_safety_ge_70!;
  const propCombo = report.odds.value_reliability_ge_70!;
  const coverage =
    report.totalRows > 0
      ? Math.round((report.oddsJoined / report.totalRows) * 1000) / 10
      : 0;

  lines.push(
    `Odds join coverage: ${report.oddsJoined}/${report.totalRows} (${coverage}%).`
  );

  if (s70.n > 0 || r70.n > 0) {
    lines.push(
      `Full history Safety≥70: ${formatAgg(s70)} | Reliability≥70: ${formatAgg(r70)}.`
    );
    if (r70.n === 0) {
      lines.push(
        "Reliability≥70 selected 0 rows - formula is much stricter than model-% Safety; do not swap Safety alone without retuning thresholds."
      );
    } else if (s70.n > 0 && ratePct(r70)! >= ratePct(s70)! && r70.n >= Math.min(50, s70.n * 0.2)) {
      lines.push(
        "Reliability≥70 hit rate ≥ Safety≥70 with usable n - Reliability is a candidate upgrade for the Safety axis."
      );
    } else if (s70.n > 0 && ratePct(r70)! > ratePct(s70)!) {
      lines.push(
        "Reliability≥70 hit rate higher but n is thin relative to Safety - promising, retune threshold/ladder before platform swap."
      );
    } else {
      lines.push(
        "Reliability≥70 does not clearly beat Safety≥70 on hit rate at similar volume - keep current Safety or retune Reliability weights."
      );
    }
  }

  if (baseCombo.n < 30 && propCombo.n < 30) {
    lines.push(
      `Combined ≥70 filters on odds subset are too small (baseline n=${baseCombo.n}, proposed n=${propCombo.n}) for a stable go/no-go on Value. Expand odds archive before platform OVR swap.`
    );
  } else {
    lines.push(
      `Odds subset OVR≥70&Safety≥70: ${formatAgg(baseCombo)} | Value≥70&Reliability≥70: ${formatAgg(propCombo)}.`
    );
    const br = ratePct(baseCombo);
    const pr = ratePct(propCombo);
    if (br != null && pr != null && propCombo.n >= 30) {
      if (pr >= br && propCombo.n >= baseCombo.n * 0.5) {
        lines.push(
          "GO (conditional): proposed combined filter matches/beats baseline hit rate with usable n - consider platform Value/Reliability after UI rename."
        );
      } else if (pr >= br) {
        lines.push(
          "SOFT GO: higher hit rate but lower volume - raise filter only if you accept fewer picks."
        );
      } else {
        lines.push(
          "NO-GO on platform OVR swap yet: proposed combined hit rate trails baseline on this sample."
        );
      }
    }
  }

  return lines;
}

async function main() {
  loadEnvLocal();
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const onlyLeague = parseLeagueArg();
  const leagueIds = onlyLeague
    ? GLPM_HOME_LEAGUE_IDS.filter((id) => id === onlyLeague)
    : [...GLPM_HOME_LEAGUE_IDS];
  if (!leagueIds.length) throw new Error(`Unknown --league ${onlyLeague}`);

  console.log("Loading glpm_market_evaluations…");
  const marketRows = await fetchAllRows<{
    match_sm_id: number;
    league_sm_id: number;
    market_id: string;
    market_key: string;
    predicted: Record<string, unknown> | null;
    actual: Record<string, unknown> | null;
    match_date: string | null;
  }>({
    supabase,
    table: "glpm_market_evaluations",
    select:
      "match_sm_id, league_sm_id, market_id, market_key, predicted, actual, match_date",
    filter: (q) =>
      leagueIds.length === 1
        ? q.eq("league_sm_id", leagueIds[0]!)
        : q.in("league_sm_id", leagueIds),
  });

  const allEvalRows = extractBacktestEvalRows(marketRows);
  console.log(
    `Extracted ${allEvalRows.length} VO-mappable eval lines from ${marketRows.length} DB rows.`
  );

  const matchDateById = new Map<number, string>();
  for (const r of allEvalRows) {
    if (!r.matchDate) continue;
    const prev = matchDateById.get(r.matchSmId);
    if (!prev || String(r.matchDate) < prev) {
      matchDateById.set(r.matchSmId, String(r.matchDate));
    }
  }

  console.log("Loading glpm_odds_snapshots (id + fuzzy join)…");
  let oddsIndex = new Map<string, number>();
  try {
    const oddsSnapshots = await fetchAllRows<OddsSnapshotRow>({
      supabase,
      table: "glpm_odds_snapshots",
      select:
        "match_sm_id,selection,decimal_odds,captured_at,home_team,away_team,commence_time,league_sm_id,book,source",
    });
    const matchIds = [...matchDateById.keys()];
    const { data: matchRows } = await supabase
      .from("glpm_matches")
      .select(
        "sm_id,match_date,kickoff_at,home_team_sm_id,away_team_sm_id,season_id,league_sm_id"
      )
      .in("sm_id", matchIds.slice(0, 5000));
    const teamIds = [
      ...new Set(
        (matchRows ?? []).flatMap((m) => [
          m.home_team_sm_id,
          m.away_team_sm_id,
        ])
      ),
    ];
    const { data: teams } = await supabase
      .from("glpm_teams")
      .select("sm_id,name")
      .in("sm_id", teamIds);
    const nameById = new Map((teams ?? []).map((t) => [t.sm_id, t.name]));
    const targets: MatchJoinTarget[] = (matchRows ?? []).map((m) => ({
      sm_id: m.sm_id,
      home_name: nameById.get(m.home_team_sm_id) ?? "",
      away_name: nameById.get(m.away_team_sm_id) ?? "",
      kickoff_at: m.kickoff_at,
      match_date: m.match_date,
      season_id: m.season_id,
      league_sm_id: m.league_sm_id,
    }));
    const joined = buildPreMatchOddsIndex(oddsSnapshots, targets);
    oddsIndex = joined.index;
    console.log(
      `Odds index entries (match×market pre-match): ${oddsIndex.size} from ${oddsSnapshots.length} snapshots (fuzzy coverage matches=${joined.coverage.matchesWithOdds}).`
    );
  } catch (err) {
    console.log(
      `Odds load failed (${err instanceof Error ? err.message : String(err)}) - continuing without odds.`
    );
    oddsIndex = buildOddsIndex([], matchDateById);
  }

  const scored: ScoredRow[] = [];
  for (const leagueSmId of leagueIds) {
    const name = GLPM_LEAGUE_META[leagueSmId]?.name ?? `league ${leagueSmId}`;
    const leagueRows = allEvalRows.filter((r) => r.leagueSmId === leagueSmId);
    console.log(`[${name}] walk-forward scoring ${leagueRows.length} rows…`);
    scored.push(...scoreLeagueRows(leagueRows, oddsIndex));
  }

  const filters = buildFilters();
  const fullAggs = aggregate(scored, filters);
  const oddsRows = scored.filter((r) => r.hasOdds);
  const oddsAggs = aggregate(scored, filters, { oddsOnly: true });

  const byLeague: Record<string, Record<string, HitAgg>> = {};
  for (const [leagueKey, rows] of groupBy(scored, (r) => String(r.leagueSmId))) {
    byLeague[leagueKey] = aggregate(rows, filters);
  }

  const byFamily: Record<string, Record<string, HitAgg>> = {};
  for (const [family, rows] of groupBy(scored, (r) => r.family)) {
    byFamily[family] = aggregate(rows, filters);
  }

  const byLeagueOdds: Record<string, Record<string, HitAgg>> = {};
  for (const [leagueKey, rows] of groupBy(oddsRows, (r) => String(r.leagueSmId))) {
    byLeagueOdds[leagueKey] = aggregate(rows, filters, { oddsOnly: true });
  }

  const byFamilyOdds: Record<string, Record<string, HitAgg>> = {};
  for (const [family, rows] of groupBy(oddsRows, (r) => r.family)) {
    byFamilyOdds[family] = aggregate(rows, filters, { oddsOnly: true });
  }

  const decision = decideGoNoGo({
    full: fullAggs,
    odds: oddsAggs,
    oddsJoined: oddsRows.length,
    totalRows: scored.length,
  });

  const report = {
    generatedAt: new Date().toISOString(),
    leagues: leagueIds,
    totalEvalDbRows: marketRows.length,
    totalScoredRows: scored.length,
    oddsSnapshotRows: oddsSnapshots.length,
    oddsJoinedRows: oddsRows.length,
    oddsJoinCoveragePct:
      scored.length > 0
        ? Math.round((oddsRows.length / scored.length) * 1000) / 10
        : 0,
    thresholds: [...THRESHOLDS],
    filters: filters.map((f) => ({
      id: f.id,
      label: f.label,
      oddsRequired: f.oddsRequired,
    })),
    fullHistory: fullAggs,
    oddsSubset: oddsAggs,
    byLeagueFull: byLeague,
    byFamilyFull: byFamily,
    byLeagueOdds,
    byFamilyOdds,
    decision,
  };

  const outDir = path.join(process.cwd(), "data/glpm/backtests");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "ovr-safety-v2-latest.json");
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

  console.log("\n=== Full history (Safety vs Reliability) ===");
  for (const t of THRESHOLDS) {
    console.log(
      `  Safety≥${t}: ${formatAgg(fullAggs[`safety_ge_${t}`]!)} | Reliability≥${t}: ${formatAgg(fullAggs[`reliability_ge_${t}`]!)}`
    );
  }

  console.log("\n=== Odds subset (OVR / Value / combined) ===");
  console.log(
    `  Joined rows: ${oddsRows.length}/${scored.length} (${report.oddsJoinCoveragePct}%)`
  );
  for (const t of THRESHOLDS) {
    console.log(
      `  OVR≥${t}: ${formatAgg(oddsAggs[`ovr_ge_${t}`]!)} | Value≥${t}: ${formatAgg(oddsAggs[`value_ge_${t}`]!)}`
    );
    console.log(
      `  OVR≥${t}&Safety≥${t}: ${formatAgg(oddsAggs[`ovr_safety_ge_${t}`]!)} | Value≥${t}&Reliability≥${t}: ${formatAgg(oddsAggs[`value_reliability_ge_${t}`]!)}`
    );
  }

  console.log("\n=== By league (full Safety≥70 vs Reliability≥70) ===");
  for (const leagueSmId of leagueIds) {
    const name = GLPM_LEAGUE_META[leagueSmId]?.name ?? String(leagueSmId);
    const ag = byLeague[String(leagueSmId)];
    if (!ag) continue;
    console.log(
      `  [${name}] Safety≥70: ${formatAgg(ag.safety_ge_70!)} | Reliability≥70: ${formatAgg(ag.reliability_ge_70!)}`
    );
  }

  console.log("\n=== By family (full Safety≥70 vs Reliability≥70) ===");
  const families = [...Object.keys(byFamily)].sort();
  for (const family of families) {
    const ag = byFamily[family]!;
    console.log(
      `  [${family}] Safety≥70: ${formatAgg(ag.safety_ge_70!)} | Reliability≥70: ${formatAgg(ag.reliability_ge_70!)}`
    );
  }

  console.log("\n=== Decision ===");
  for (const line of decision) console.log(`  ${line}`);
  console.log(`\nWrote ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
