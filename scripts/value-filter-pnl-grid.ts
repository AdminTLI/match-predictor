/**
 * /value filter grid P&L + hit-rate simulator on CX walk-forward lines.
 *
 * Usage:
 *   npx tsx scripts/value-filter-pnl-grid.ts
 *   npx tsx scripts/value-filter-pnl-grid.ts --bankroll 1000
 */
import fs from "fs";
import path from "path";
import { GLPM_LEAGUE_META } from "../src/lib/glpm/live-scores/league-meta";
import { computeOvrSafety } from "../src/lib/value-opportunities/ovr-safety";
import {
  computeReliabilityScore,
} from "../src/lib/value-opportunities/score-v2";
import {
  suggestKellyStake,
  KELLY_MAX_STAKE_FRACTION,
} from "../src/lib/value-opportunities/kelly-stake";
import {
  suggestValueAction,
  type ValueAction,
} from "../src/lib/value-opportunities/value-action";
import {
  rowMatchesFilters,
  type ValueOpportunityFiltersState,
  DEFAULT_VALUE_FILTERS,
} from "../src/lib/value-opportunities/row-filters";
import {
  buildWalkForwardDayBuckets,
  lookupConfidenceAsOf,
  type BacktestEvalRow,
} from "../src/lib/value-opportunities/walkforward-confidence";
import type { ConfidenceLookup } from "../src/lib/value-opportunities/confidence-layer";

type WfLine = {
  seasonId: number;
  seasonLabel: string;
  leagueSmId: number;
  matchSmId: number;
  matchDate: string;
  gameweek: number | null;
  marketKey: string;
  family: string;
  modelProb: number;
  hit: boolean;
  bookOdds: number | null;
};

type ScoredBet = {
  line: WfLine;
  ovrScore: number | null;
  reliabilityScore: number;
  confidence: ConfidenceLookup;
  modelEdgePct: number | null;
  histEdgePct: number | null;
  kellyFraction: number;
  action: ValueAction;
};

type StakeMode =
  | "flat_2_50"
  | "kelly_live"
  | "kelly_half"
  | "kelly_quarter"
  | "kelly_agg_5pct";

type FilterSpec = {
  id: string;
  label: string;
  filters: ValueOpportunityFiltersState;
};

type SimResult = {
  filterId: string;
  label: string;
  seasonLabel: string;
  stakeMode: StakeMode;
  n: number;
  hits: number;
  hitRate: number | null;
  staked: number;
  pnl: number;
  roi: number | null;
  maxDrawdown: number;
  calmar: number | null;
  sharpe: number | null;
  avgOdds: number | null;
  betsPerWeek: number | null;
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

function argValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx < 0) return null;
  return process.argv[idx + 1] ?? null;
}

function readJsonl(filePath: string): WfLine[] {
  if (!fs.existsSync(filePath)) return [];
  return fs
    .readFileSync(filePath, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l) as WfLine);
}

function baseFilters(
  patch: Partial<ValueOpportunityFiltersState>
): ValueOpportunityFiltersState {
  return {
    ...DEFAULT_VALUE_FILTERS,
    requireBookOdds: true,
    bankroll: "1000",
    ...patch,
  };
}

function buildFilterGrid(): FilterSpec[] {
  const out: FilterSpec[] = [];
  out.push({
    id: "baseline_ovr70_rel70",
    label: "OVR≥70 & Reliability≥70 (current test)",
    filters: baseFilters({ ovrMin: "70", reliabilityMin: "70" }),
  });

  for (const t of [60, 70, 80]) {
    out.push({
      id: `ovr_ge_${t}`,
      label: `OVR≥${t}`,
      filters: baseFilters({ ovrMin: String(t) }),
    });
    out.push({
      id: `rel_ge_${t}`,
      label: `Reliability≥${t}`,
      filters: baseFilters({ reliabilityMin: String(t) }),
    });
    out.push({
      id: `ovr_rel_ge_${t}`,
      label: `OVR≥${t} & Reliability≥${t}`,
      filters: baseFilters({
        ovrMin: String(t),
        reliabilityMin: String(t),
      }),
    });
  }

  out.push({
    id: "tier_strong",
    label: "Confidence Strong",
    filters: baseFilters({ tiers: ["strong"] }),
  });
  out.push({
    id: "tier_mod_strong",
    label: "Confidence Moderate+Strong",
    filters: baseFilters({ tiers: ["moderate", "strong"] }),
  });
  out.push({
    id: "action_bet",
    label: "Action=Bet",
    filters: baseFilters({ actions: ["bet"] }),
  });

  for (const [id, histEdge, label] of [
    ["hist_gt0", "gt0", "Hist edge >0%"],
    ["hist_gte3", "gte3", "Hist edge ≥3%"],
    ["hist_gte5", "gte5", "Hist edge ≥5%"],
    ["hist_gte8", "gte8", "Hist edge ≥8%"],
  ] as const) {
    out.push({
      id,
      label,
      filters: baseFilters({ histEdge }),
    });
  }

  for (const e of [0, 3, 5, 8]) {
    out.push({
      id: `model_edge_ge_${e}`,
      label: `Model edge ≥${e}%`,
      filters: baseFilters({ modelEdgeMin: String(e) }),
    });
  }

  out.push({
    id: "signal_kelly",
    label: "Signal Kelly>0",
    filters: baseFilters({ signals: ["kelly_positive"] }),
  });
  out.push({
    id: "signal_hist",
    label: "Signal +Hist edge",
    filters: baseFilters({ signals: ["positive_hist_edge"] }),
  });
  out.push({
    id: "signal_model",
    label: "Signal +Model edge",
    filters: baseFilters({ signals: ["positive_model_edge"] }),
  });

  // Focused combos
  out.push({
    id: "combo_bet_ovr70_rel70",
    label: "Bet + OVR≥70 + Rel≥70",
    filters: baseFilters({
      actions: ["bet"],
      ovrMin: "70",
      reliabilityMin: "70",
    }),
  });
  out.push({
    id: "combo_bet_strong_hist3",
    label: "Bet + Strong + Hist≥3%",
    filters: baseFilters({
      actions: ["bet"],
      tiers: ["strong"],
      histEdge: "gte3",
    }),
  });
  out.push({
    id: "combo_bet_modstrong_edge5",
    label: "Bet + Mod/Strong + Model edge≥5%",
    filters: baseFilters({
      actions: ["bet"],
      tiers: ["moderate", "strong"],
      modelEdgeMin: "5",
    }),
  });
  out.push({
    id: "combo_ovr70_rel70_hist0_kelly",
    label: "OVR≥70 + Rel≥70 + Hist>0 + Kelly>0",
    filters: baseFilters({
      ovrMin: "70",
      reliabilityMin: "70",
      histEdge: "gt0",
      signals: ["kelly_positive"],
    }),
  });
  out.push({
    id: "combo_action_bet_kelly_edge3",
    label: "Bet + Kelly>0 + Model edge≥3%",
    filters: baseFilters({
      actions: ["bet"],
      signals: ["kelly_positive"],
      modelEdgeMin: "3",
    }),
  });

  return out;
}

function scoreSeasonLines(lines: WfLine[]): ScoredBet[] {
  const evalRows: BacktestEvalRow[] = lines.map((l) => ({
    matchSmId: l.matchSmId,
    leagueSmId: l.leagueSmId,
    marketKey: l.marketKey,
    predictedProb: l.modelProb,
    hit: l.hit,
    matchDate: l.matchDate,
  }));
  const buckets = buildWalkForwardDayBuckets(evalRows);
  const lineByKey = new Map(
    lines.map((l) => [`${l.matchSmId}|${l.marketKey}|${l.matchDate}`, l])
  );
  const scored: ScoredBet[] = [];

  for (const bucket of buckets) {
    for (const row of bucket.rows) {
      const line = lineByKey.get(
        `${row.matchSmId}|${row.marketKey}|${row.matchDate}`
      );
      if (!line) continue;
      const confidence: ConfidenceLookup = lookupConfidenceAsOf(
        row.marketKey,
        row.predictedProb,
        bucket.layer
      );

      const ovr = computeOvrSafety({
        modelProb: line.modelProb,
        bookOdds: line.bookOdds,
      });
      const reliability = computeReliabilityScore(confidence);
      const modelEdgePct =
        line.bookOdds != null && line.bookOdds > 1
          ? (line.modelProb * line.bookOdds - 1) * 100
          : null;

      const kelly =
        line.bookOdds != null
          ? suggestKellyStake({
              modelProb: line.modelProb,
              decimalOdds: line.bookOdds,
              confidence,
              bankroll: 1000,
            })
          : null;

      const histEdgePct =
        kelly != null && line.bookOdds != null
          ? (kelly.pUsed * line.bookOdds - 1) * 100
          : null;

      const action =
        kelly != null
          ? suggestValueAction({
              bookOdds: line.bookOdds,
              kelly,
              confidence,
              modelEdgePct,
              histEdgePct,
              marketKey: line.marketKey,
              leagueSmId: line.leagueSmId,
            }).action
          : "pass";

      scored.push({
        line,
        ovrScore: ovr.ovrScore,
        reliabilityScore: reliability.reliabilityScore,
        confidence,
        modelEdgePct,
        histEdgePct,
        kellyFraction: kelly?.fraction ?? 0,
        action,
      });
    }
  }
  return scored;
}

function stakeEuros(
  bet: ScoredBet,
  mode: StakeMode,
  bankroll: number
): number {
  if (bet.line.bookOdds == null || bet.line.bookOdds <= 1) return 0;
  if (mode === "flat_2_50") return 2.5;
  const live = bet.kellyFraction * bankroll;
  if (mode === "kelly_live") return live;
  if (mode === "kelly_half") return live * 0.5;
  if (mode === "kelly_quarter") return live * 0.25;
  // aggressive: rescale as if max stake fraction were 5%
  const scale = 0.05 / KELLY_MAX_STAKE_FRACTION;
  return Math.min(bankroll * 0.05, live * scale);
}

function simulate(
  bets: ScoredBet[],
  spec: FilterSpec,
  stakeMode: StakeMode,
  seasonLabel: string,
  bankrollStart: number
): SimResult {
  const matched = bets.filter((b) =>
    rowMatchesFilters(
      {
        modelProb: b.line.modelProb,
        fairOdds:
          b.line.modelProb > 0 ? 1 / b.line.modelProb : null,
        bookOdds: b.line.bookOdds,
        modelEdgePct: b.modelEdgePct,
        histEdgePct: b.histEdgePct,
        ovrScore: b.ovrScore,
        reliabilityScore: b.reliabilityScore,
        confidence: b.confidence,
        kelly: { fraction: b.kellyFraction },
        action: { action: b.action },
      },
      spec.filters
    )
  );

  // Chronological
  matched.sort((a, b) => {
    if (a.line.matchDate !== b.line.matchDate) {
      return a.line.matchDate.localeCompare(b.line.matchDate);
    }
    return a.line.matchSmId - b.line.matchSmId;
  });

  let bankroll = bankrollStart;
  let peak = bankrollStart;
  let maxDd = 0;
  let staked = 0;
  let pnl = 0;
  let hits = 0;
  const unitReturns: number[] = [];
  let oddsSum = 0;
  let oddsN = 0;
  const dates = new Set<string>();

  for (const bet of matched) {
    const stake = stakeEuros(bet, stakeMode, bankroll);
    if (!(stake > 0) || bet.line.bookOdds == null) continue;
    dates.add(bet.line.matchDate);
    staked += stake;
    oddsSum += bet.line.bookOdds;
    oddsN += 1;
    const profit = bet.line.hit
      ? stake * (bet.line.bookOdds - 1)
      : -stake;
    if (bet.line.hit) hits += 1;
    pnl += profit;
    bankroll += profit;
    unitReturns.push(profit / stake);
    peak = Math.max(peak, bankroll);
    maxDd = Math.max(maxDd, peak - bankroll);
  }

  const n = matched.filter(
    (b) => stakeEuros(b, stakeMode, bankrollStart) > 0 && b.line.bookOdds != null
  ).length;
  // recount n properly
  const placed = unitReturns.length;
  const mean =
    unitReturns.length > 0
      ? unitReturns.reduce((a, b) => a + b, 0) / unitReturns.length
      : null;
  const variance =
    mean != null && unitReturns.length > 1
      ? unitReturns.reduce((a, r) => a + (r - mean) ** 2, 0) /
        (unitReturns.length - 1)
      : null;
  const sharpe =
    mean != null && variance != null && variance > 0
      ? mean / Math.sqrt(variance)
      : null;
  const weeks =
    dates.size > 0
      ? Math.max(
          1,
          (Date.parse([...dates].sort().at(-1)!) -
            Date.parse([...dates].sort()[0]!)) /
            (7 * 86400000)
        )
      : null;

  return {
    filterId: spec.id,
    label: spec.label,
    seasonLabel,
    stakeMode,
    n: placed,
    hits,
    hitRate: placed > 0 ? hits / placed : null,
    staked,
    pnl,
    roi: staked > 0 ? pnl / staked : null,
    maxDrawdown: maxDd,
    calmar: maxDd > 0 ? pnl / maxDd : pnl > 0 ? Infinity : null,
    sharpe,
    avgOdds: oddsN > 0 ? oddsSum / oddsN : null,
    betsPerWeek: weeks != null && weeks > 0 ? placed / weeks : null,
  };
}

function familyHitRates(lines: WfLine[]): Record<string, { n: number; hits: number; hitRate: number }> {
  const by: Record<string, { n: number; hits: number }> = {};
  for (const l of lines) {
    const b = by[l.family] ?? { n: 0, hits: 0 };
    b.n += 1;
    if (l.hit) b.hits += 1;
    by[l.family] = b;
  }
  return Object.fromEntries(
    Object.entries(by).map(([k, v]) => [
      k,
      { ...v, hitRate: v.n > 0 ? v.hits / v.n : 0 },
    ])
  );
}

function familyHitRatesOdds(lines: WfLine[]): Record<string, { n: number; hits: number; hitRate: number }> {
  return familyHitRates(lines.filter((l) => l.bookOdds != null));
}

async function main() {
  loadEnvLocal();
  const bankroll = Number(argValue("--bankroll") ?? "1000");
  const wfDir = path.join(process.cwd(), "data/glpm/backtests/cx-walkforward");
  const allPath = path.join(wfDir, "all-lines.jsonl");
  let lines = readJsonl(allPath);
  if (!lines.length) {
    // concatenate season files
    if (fs.existsSync(wfDir)) {
      for (const f of fs.readdirSync(wfDir)) {
        if (f.startsWith("season-") && f.endsWith(".jsonl")) {
          lines = lines.concat(readJsonl(path.join(wfDir, f)));
        }
      }
    }
  }
  if (!lines.length) {
    throw new Error(
      "No walk-forward lines found. Run scripts/glpm-cx-walkforward-recompute.ts first."
    );
  }

  console.log(`Loaded ${lines.length} walk-forward lines`);
  const filters = buildFilterGrid();
  const stakeModes: StakeMode[] = [
    "flat_2_50",
    "kelly_live",
    "kelly_half",
    "kelly_quarter",
    "kelly_agg_5pct",
  ];

  const results: SimResult[] = [];
  const seasonLabels = ["25/26", "26/27", "all"] as const;

  for (const seasonLabel of seasonLabels) {
    const seasonLines =
      seasonLabel === "all"
        ? lines
        : lines.filter((l) => l.seasonLabel === seasonLabel);
    if (!seasonLines.length) continue;

    console.log(`\nScoring ${seasonLabel} (${seasonLines.length} lines)…`);
    // Score within-season only (no cross-season confidence leakage)
    const scored = scoreSeasonLines(seasonLines);
    const oddsScored = scored.filter((s) => s.line.bookOdds != null);
    console.log(
      `  scored=${scored.length} withOdds=${oddsScored.length}`
    );

    for (const spec of filters) {
      for (const mode of stakeModes) {
        results.push(
          simulate(oddsScored, spec, mode, seasonLabel, bankroll)
        );
      }
    }

    // Also attach family tables into report later via side channel
    (globalThis as unknown as { __fam?: unknown }).__fam = {
      ...((globalThis as unknown as { __fam?: object }).__fam ?? {}),
      [seasonLabel]: {
        all: familyHitRates(seasonLines),
        odds: familyHitRatesOdds(seasonLines),
        byLeague: Object.fromEntries(
          [...new Set(seasonLines.map((l) => l.leagueSmId))].map((id) => {
            const subset = seasonLines.filter((l) => l.leagueSmId === id);
            const hits = subset.filter((l) => l.hit).length;
            return [
              GLPM_LEAGUE_META[id]?.name ?? String(id),
              {
                n: subset.length,
                hits,
                hitRate: subset.length ? hits / subset.length : 0,
                withOdds: subset.filter((l) => l.bookOdds != null).length,
              },
            ];
          })
        ),
      },
    };
  }

  // Rank profiles on 26/27 kelly_live and all kelly_live with n>=20
  const rankPool = results.filter(
    (r) =>
      r.stakeMode === "kelly_live" &&
      (r.seasonLabel === "26/27" || r.seasonLabel === "all") &&
      r.n >= 15
  );
  const byCalmar = [...rankPool].sort((a, b) => {
    const ac = a.calmar == null || !Number.isFinite(a.calmar) ? -Infinity : a.calmar;
    const bc = b.calmar == null || !Number.isFinite(b.calmar) ? -Infinity : b.calmar;
    if (bc !== ac) return bc - ac;
    return (b.roi ?? -999) - (a.roi ?? -999);
  });

  const conservative = [...rankPool]
    .filter((r) => r.n >= 15)
    .sort((a, b) => a.maxDrawdown - b.maxDrawdown || (b.roi ?? 0) - (a.roi ?? 0))[0];
  const balanced = byCalmar[0];
  const aggressive = [...rankPool].sort(
    (a, b) => (b.pnl ?? 0) - (a.pnl ?? 0) || (b.roi ?? 0) - (a.roi ?? 0)
  )[0];

  const report = {
    generatedAt: new Date().toISOString(),
    bankrollStart: bankroll,
    totalLines: lines.length,
    linesWithOdds: lines.filter((l) => l.bookOdds != null).length,
    familyAndLeague: (globalThis as unknown as { __fam?: unknown }).__fam,
    results,
    profiles: {
      conservative,
      balanced,
      aggressive,
      recommended: balanced ?? aggressive ?? conservative,
    },
    top10ByCalmar: byCalmar.slice(0, 10),
    baseline: results.filter((r) => r.filterId === "baseline_ovr70_rel70"),
  };

  const outDir = path.join(process.cwd(), "data/glpm/backtests");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "value-filter-pnl-latest.json");
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`\nWrote ${outPath}`);
  console.log("\n=== Recommended profile ===");
  console.log(JSON.stringify(report.profiles.recommended, null, 2));
  console.log("\n=== Top 5 by Calmar (Kelly live) ===");
  for (const r of byCalmar.slice(0, 5)) {
    console.log(
      `  [${r.seasonLabel}] ${r.label}: n=${r.n} hit=${((r.hitRate ?? 0) * 100).toFixed(1)}% ROI=${((r.roi ?? 0) * 100).toFixed(1)}% PnL=${r.pnl.toFixed(2)} DD=${r.maxDrawdown.toFixed(2)} Calmar=${r.calmar == null ? "n/a" : Number.isFinite(r.calmar) ? r.calmar.toFixed(2) : "inf"}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
