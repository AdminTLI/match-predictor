/**
 * Exhaustive-ish Value-page filter strategy search on as-of CX walk-forward lines.
 *
 * Uses match-day expanding confidence + as-of model probs from
 * data/glpm/backtests/cx-walkforward/all-lines.jsonl (not live today board).
 *
 * Usage:
 *   npx tsx scripts/value-filter-strategy-search.ts
 *   npx tsx scripts/value-filter-strategy-search.ts --bankroll 1000 --min-n 12
 */
import fs from "fs";
import path from "path";
import { GLPM_LEAGUE_META } from "../src/lib/glpm/live-scores/league-meta";
import { computeOvrSafety } from "../src/lib/value-opportunities/ovr-safety";
import { computeReliabilityScore } from "../src/lib/value-opportunities/score-v2";
import {
  suggestKellyStake,
  KELLY_MAX_STAKE_FRACTION,
} from "../src/lib/value-opportunities/kelly-stake";
import { suggestValueAction } from "../src/lib/value-opportunities/value-action";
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
  action: "pass" | "watch" | "bet";
};

type StakeMode = "flat_2_50" | "kelly_live" | "kelly_half" | "kelly_quarter";

type FilterSpec = {
  id: string;
  label: string;
  filters: ValueOpportunityFiltersState;
};

type WeekSlice = {
  weekStart: string;
  n: number;
  hits: number;
  hitRate: number | null;
  staked: number;
  pnl: number;
  roi: number | null;
};

type SimResult = {
  filterId: string;
  label: string;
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
  avgEdgePct: number | null;
  avgEvPct: number | null;
  uniqueMatches: number;
  dateMin: string | null;
  dateMax: string | null;
  byWeek: WeekSlice[];
  byFamily: Record<string, { n: number; hits: number; hitRate: number | null; roi: number | null }>;
  byLeague: Record<string, { n: number; hits: number; hitRate: number | null; roi: number | null }>;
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

function base(
  patch: Partial<ValueOpportunityFiltersState>
): ValueOpportunityFiltersState {
  return {
    ...DEFAULT_VALUE_FILTERS,
    requireBookOdds: true,
    bankroll: "1000",
    ...patch,
  };
}

function weekStart(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

/** Build a broad but bounded Value-page filter search space. */
function buildFilterGrid(): FilterSpec[] {
  const out: FilterSpec[] = [];
  const seen = new Set<string>();

  const push = (id: string, label: string, patch: Partial<ValueOpportunityFiltersState>) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ id, label, filters: base(patch) });
  };

  // Production + prior baselines
  push("prod_ovr70_rel60", "OVR≥70 + Rel≥60 (production)", {
    ovrMin: "70",
    reliabilityMin: "60",
  });
  push("prod_ovr70_rel70", "OVR≥70 + Rel≥70", {
    ovrMin: "70",
    reliabilityMin: "70",
  });
  push("balanced_prior", "Bet + Mod/Strong + Model edge≥5%", {
    actions: ["bet"],
    tiers: ["moderate", "strong"],
    modelEdgeMin: "5",
  });

  // Single-axis scans
  for (const o of [60, 70, 75, 80, 85, 90]) {
    push(`ovr_${o}`, `OVR≥${o}`, { ovrMin: String(o) });
  }
  for (const r of [50, 60, 65, 70, 75, 80, 85]) {
    push(`rel_${r}`, `Rel≥${r}`, { reliabilityMin: String(r) });
  }
  for (const e of [0, 3, 5, 8, 10, 12]) {
    push(`edge_${e}`, `Model edge≥${e}%`, { modelEdgeMin: String(e) });
  }
  for (const [id, hist, label] of [
    ["hist_gt0", "gt0", "Hist edge>0%"],
    ["hist_3", "gte3", "Hist edge≥3%"],
    ["hist_5", "gte5", "Hist edge≥5%"],
    ["hist_8", "gte8", "Hist edge≥8%"],
  ] as const) {
    push(id, label, { histEdge: hist });
  }
  push("action_bet", "Action=Bet", { actions: ["bet"] });
  push("action_bet_watch", "Action=Bet|Watch", { actions: ["bet", "watch"] });
  push("tier_strong", "Tier=Strong", { tiers: ["strong"] });
  push("tier_mod_strong", "Tier=Mod+Strong", { tiers: ["moderate", "strong"] });
  push("sig_kelly", "Signal Kelly>0", { signals: ["kelly_positive"] });
  push("sig_hist", "Signal +Hist edge", { signals: ["positive_hist_edge"] });
  push("sig_model", "Signal +Model edge", { signals: ["positive_model_edge"] });

  // Odds bands (favorites vs longer)
  for (const max of ["1.60", "1.80", "2.00", "2.20", "2.50", "3.00"]) {
    push(`odds_max_${max.replace(".", "")}`, `Market odds≤${max}`, {
      marketOddsMax: max,
    });
  }
  for (const min of ["1.20", "1.30", "1.40", "1.50"]) {
    push(`odds_min_${min.replace(".", "")}`, `Market odds≥${min}`, {
      marketOddsMin: min,
    });
  }
  push("odds_band_130_220", "Market odds 1.30–2.20", {
    marketOddsMin: "1.30",
    marketOddsMax: "2.20",
  });
  push("odds_band_140_200", "Market odds 1.40–2.00", {
    marketOddsMin: "1.40",
    marketOddsMax: "2.00",
  });

  // Model prob floors
  for (const p of [55, 60, 65, 70, 75]) {
    push(`pmin_${p}`, `Model p≥${p}%`, { modelProbMin: String(p) });
  }

  // Core 2-way: OVR x Rel
  for (const o of [60, 70, 75, 80]) {
    for (const r of [60, 65, 70, 75, 80]) {
      push(`ovr${o}_rel${r}`, `OVR≥${o} + Rel≥${r}`, {
        ovrMin: String(o),
        reliabilityMin: String(r),
      });
    }
  }

  // Production-like + action / tier / edge / hist
  for (const o of [70, 75, 80]) {
    for (const r of [60, 70]) {
      push(`ovr${o}_rel${r}_bet`, `OVR≥${o}+Rel≥${r}+Bet`, {
        ovrMin: String(o),
        reliabilityMin: String(r),
        actions: ["bet"],
      });
      push(`ovr${o}_rel${r}_strong`, `OVR≥${o}+Rel≥${r}+Strong`, {
        ovrMin: String(o),
        reliabilityMin: String(r),
        tiers: ["strong"],
      });
      push(`ovr${o}_rel${r}_modstrong`, `OVR≥${o}+Rel≥${r}+Mod/Strong`, {
        ovrMin: String(o),
        reliabilityMin: String(r),
        tiers: ["moderate", "strong"],
      });
      for (const e of [3, 5, 8]) {
        push(`ovr${o}_rel${r}_edge${e}`, `OVR≥${o}+Rel≥${r}+Edge≥${e}%`, {
          ovrMin: String(o),
          reliabilityMin: String(r),
          modelEdgeMin: String(e),
        });
        push(
          `ovr${o}_rel${r}_bet_edge${e}`,
          `OVR≥${o}+Rel≥${r}+Bet+Edge≥${e}%`,
          {
            ovrMin: String(o),
            reliabilityMin: String(r),
            actions: ["bet"],
            modelEdgeMin: String(e),
          }
        );
      }
      for (const hist of [
        ["gt0", "Hist>0"],
        ["gte3", "Hist≥3"],
        ["gte5", "Hist≥5"],
      ] as const) {
        push(`ovr${o}_rel${r}_${hist[0]}`, `OVR≥${o}+Rel≥${r}+${hist[1]}`, {
          ovrMin: String(o),
          reliabilityMin: String(r),
          histEdge: hist[0],
        });
      }
      push(`ovr${o}_rel${r}_kelly`, `OVR≥${o}+Rel≥${r}+Kelly>0`, {
        ovrMin: String(o),
        reliabilityMin: String(r),
        signals: ["kelly_positive"],
      });
      push(`ovr${o}_rel${r}_odds220`, `OVR≥${o}+Rel≥${r}+Odds≤2.20`, {
        ovrMin: String(o),
        reliabilityMin: String(r),
        marketOddsMax: "2.20",
      });
      push(`ovr${o}_rel${r}_odds200`, `OVR≥${o}+Rel≥${r}+Odds≤2.00`, {
        ovrMin: String(o),
        reliabilityMin: String(r),
        marketOddsMax: "2.00",
      });
      push(`ovr${o}_rel${r}_band`, `OVR≥${o}+Rel≥${r}+Odds 1.30–2.20`, {
        ovrMin: String(o),
        reliabilityMin: String(r),
        marketOddsMin: "1.30",
        marketOddsMax: "2.20",
      });
    }
  }

  // Balanced-style expansions
  for (const e of [3, 5, 8]) {
    push(`bet_modstrong_edge${e}`, `Bet+Mod/Strong+Edge≥${e}%`, {
      actions: ["bet"],
      tiers: ["moderate", "strong"],
      modelEdgeMin: String(e),
    });
    push(`bet_strong_edge${e}`, `Bet+Strong+Edge≥${e}%`, {
      actions: ["bet"],
      tiers: ["strong"],
      modelEdgeMin: String(e),
    });
    push(`bet_modstrong_edge${e}_odds220`, `Bet+Mod/Strong+Edge≥${e}%+Odds≤2.20`, {
      actions: ["bet"],
      tiers: ["moderate", "strong"],
      modelEdgeMin: String(e),
      marketOddsMax: "2.20",
    });
  }
  for (const hist of ["gt0", "gte3", "gte5"] as const) {
    push(`bet_strong_${hist}`, `Bet+Strong+${hist}`, {
      actions: ["bet"],
      tiers: ["strong"],
      histEdge: hist,
    });
    push(`bet_modstrong_${hist}`, `Bet+Mod/Strong+${hist}`, {
      actions: ["bet"],
      tiers: ["moderate", "strong"],
      histEdge: hist,
    });
  }

  // Triple gates around best production ideas
  const triples: Array<[string, Partial<ValueOpportunityFiltersState>]> = [
    [
      "ovr70_rel60_bet_edge5",
      { ovrMin: "70", reliabilityMin: "60", actions: ["bet"], modelEdgeMin: "5" },
    ],
    [
      "ovr70_rel60_bet_hist3",
      { ovrMin: "70", reliabilityMin: "60", actions: ["bet"], histEdge: "gte3" },
    ],
    [
      "ovr70_rel70_bet_edge5",
      { ovrMin: "70", reliabilityMin: "70", actions: ["bet"], modelEdgeMin: "5" },
    ],
    [
      "ovr75_rel60_bet_edge5",
      { ovrMin: "75", reliabilityMin: "60", actions: ["bet"], modelEdgeMin: "5" },
    ],
    [
      "ovr70_rel60_strong_edge5",
      {
        ovrMin: "70",
        reliabilityMin: "60",
        tiers: ["strong"],
        modelEdgeMin: "5",
      },
    ],
    [
      "ovr70_rel60_modstrong_edge5",
      {
        ovrMin: "70",
        reliabilityMin: "60",
        tiers: ["moderate", "strong"],
        modelEdgeMin: "5",
      },
    ],
    [
      "ovr70_rel60_kelly_edge5",
      {
        ovrMin: "70",
        reliabilityMin: "60",
        signals: ["kelly_positive"],
        modelEdgeMin: "5",
      },
    ],
    [
      "ovr80_rel60_odds220",
      { ovrMin: "80", reliabilityMin: "60", marketOddsMax: "2.20" },
    ],
    [
      "ovr80_rel70_odds200",
      { ovrMin: "80", reliabilityMin: "70", marketOddsMax: "2.00" },
    ],
    [
      "rel70_bet_edge5_odds220",
      {
        reliabilityMin: "70",
        actions: ["bet"],
        modelEdgeMin: "5",
        marketOddsMax: "2.20",
      },
    ],
    [
      "rel70_strong_hist3",
      { reliabilityMin: "70", tiers: ["strong"], histEdge: "gte3" },
    ],
    [
      "p65_rel60_odds220",
      { modelProbMin: "65", reliabilityMin: "60", marketOddsMax: "2.20" },
    ],
    [
      "p70_rel60_bet",
      { modelProbMin: "70", reliabilityMin: "60", actions: ["bet"] },
    ],
    [
      "ovr70_rel60_band_edge5",
      {
        ovrMin: "70",
        reliabilityMin: "60",
        marketOddsMin: "1.30",
        marketOddsMax: "2.20",
        modelEdgeMin: "5",
      },
    ],
    [
      "ovr70_rel70_band",
      {
        ovrMin: "70",
        reliabilityMin: "70",
        marketOddsMin: "1.30",
        marketOddsMax: "2.20",
      },
    ],
  ];
  for (const [id, patch] of triples) {
    push(id, id.replaceAll("_", " "), patch);
  }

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
      const confidence = lookupConfidenceAsOf(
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

function stakeEuros(bet: ScoredBet, mode: StakeMode, bankroll: number): number {
  if (bet.line.bookOdds == null || bet.line.bookOdds <= 1) return 0;
  if (mode === "flat_2_50") return 2.5;
  const live = bet.kellyFraction * bankroll;
  if (!(live > 0)) return 0;
  if (mode === "kelly_live") return live;
  if (mode === "kelly_half") return live * 0.5;
  return live * 0.25;
}

function simulate(
  bets: ScoredBet[],
  spec: FilterSpec,
  stakeMode: StakeMode,
  bankrollStart: number
): SimResult {
  const matched = bets.filter((b) =>
    rowMatchesFilters(
      {
        modelProb: b.line.modelProb,
        fairOdds: b.line.modelProb > 0 ? 1 / b.line.modelProb : null,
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
  let oddsSum = 0;
  let edgeSum = 0;
  let evSum = 0;
  const unitReturns: number[] = [];
  const matchIds = new Set<number>();
  const weekMap = new Map<string, { n: number; hits: number; staked: number; pnl: number }>();
  const famMap = new Map<string, { n: number; hits: number; staked: number; pnl: number }>();
  const leagueMap = new Map<string, { n: number; hits: number; staked: number; pnl: number }>();
  const dates: string[] = [];

  for (const bet of matched) {
    const stake = stakeEuros(bet, stakeMode, bankroll);
    if (!(stake > 0) || bet.line.bookOdds == null) continue;
    dates.push(bet.line.matchDate);
    matchIds.add(bet.line.matchSmId);
    staked += stake;
    oddsSum += bet.line.bookOdds;
    const marketProb = 1 / bet.line.bookOdds;
    edgeSum += bet.line.modelProb - marketProb;
    evSum += bet.line.modelProb * bet.line.bookOdds - 1;
    const profit = bet.line.hit ? stake * (bet.line.bookOdds - 1) : -stake;
    if (bet.line.hit) hits += 1;
    pnl += profit;
    bankroll += profit;
    unitReturns.push(profit / stake);
    peak = Math.max(peak, bankroll);
    maxDd = Math.max(maxDd, peak - bankroll);

    const wk = weekStart(bet.line.matchDate);
    const w = weekMap.get(wk) ?? { n: 0, hits: 0, staked: 0, pnl: 0 };
    w.n += 1;
    if (bet.line.hit) w.hits += 1;
    w.staked += stake;
    w.pnl += profit;
    weekMap.set(wk, w);

    const fam = bet.line.family;
    const f = famMap.get(fam) ?? { n: 0, hits: 0, staked: 0, pnl: 0 };
    f.n += 1;
    if (bet.line.hit) f.hits += 1;
    f.staked += stake;
    f.pnl += profit;
    famMap.set(fam, f);

    const league =
      GLPM_LEAGUE_META[bet.line.leagueSmId]?.name ?? String(bet.line.leagueSmId);
    const lg = leagueMap.get(league) ?? { n: 0, hits: 0, staked: 0, pnl: 0 };
    lg.n += 1;
    if (bet.line.hit) lg.hits += 1;
    lg.staked += stake;
    lg.pnl += profit;
    leagueMap.set(league, lg);
  }

  const placed = unitReturns.length;
  const mean =
    placed > 0 ? unitReturns.reduce((a, b) => a + b, 0) / placed : null;
  const variance =
    mean != null && placed > 1
      ? unitReturns.reduce((a, r) => a + (r - mean) ** 2, 0) / (placed - 1)
      : null;
  const sharpe =
    mean != null && variance != null && variance > 0
      ? mean / Math.sqrt(variance)
      : null;

  const toRate = (m: Map<string, { n: number; hits: number; staked: number; pnl: number }>) =>
    Object.fromEntries(
      [...m.entries()].map(([k, v]) => [
        k,
        {
          n: v.n,
          hits: v.hits,
          hitRate: v.n ? v.hits / v.n : null,
          roi: v.staked ? v.pnl / v.staked : null,
        },
      ])
    );

  return {
    filterId: spec.id,
    label: spec.label,
    stakeMode,
    n: placed,
    hits,
    hitRate: placed ? hits / placed : null,
    staked,
    pnl,
    roi: staked ? pnl / staked : null,
    maxDrawdown: maxDd,
    calmar: maxDd > 0 ? pnl / maxDd : pnl > 0 ? Number.POSITIVE_INFINITY : null,
    sharpe,
    avgOdds: placed ? oddsSum / placed : null,
    avgEdgePct: placed ? (edgeSum / placed) * 100 : null,
    avgEvPct: placed ? (evSum / placed) * 100 : null,
    uniqueMatches: matchIds.size,
    dateMin: dates.sort()[0] ?? null,
    dateMax: dates.sort().at(-1) ?? null,
    byWeek: [...weekMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([weekStartDate, v]) => ({
        weekStart: weekStartDate,
        n: v.n,
        hits: v.hits,
        hitRate: v.n ? v.hits / v.n : null,
        staked: v.staked,
        pnl: v.pnl,
        roi: v.staked ? v.pnl / v.staked : null,
      })),
    byFamily: toRate(famMap),
    byLeague: toRate(leagueMap),
  };
}

function main() {
  loadEnvLocal();
  const bankroll = Number(argValue("--bankroll") ?? "1000");
  const minN = Number(argValue("--min-n") ?? "12");
  const wfPath = path.join(
    process.cwd(),
    "data/glpm/backtests/cx-walkforward/all-lines.jsonl"
  );
  const lines = readJsonl(wfPath).filter((l) => l.seasonLabel === "26/27");
  if (!lines.length) {
    throw new Error(`No 26/27 walk-forward lines at ${wfPath}`);
  }

  const withOdds = lines.filter((l) => l.bookOdds != null);
  console.log(
    `Loaded ${lines.length} lines (${withOdds.length} with pre-match odds)`
  );
  const dates = withOdds.map((l) => l.matchDate).sort();
  console.log(`Odds window: ${dates[0]} -> ${dates.at(-1)}`);

  console.log("Scoring as-of walk-forward confidence…");
  const scored = scoreSeasonLines(lines).filter((s) => s.line.bookOdds != null);
  console.log(`Scored odds-backed rows: ${scored.length}`);

  const filters = buildFilterGrid();
  console.log(`Filter combos: ${filters.length}`);
  const stakeModes: StakeMode[] = [
    "flat_2_50",
    "kelly_quarter",
    "kelly_half",
    "kelly_live",
  ];

  const results: SimResult[] = [];
  for (const spec of filters) {
    for (const mode of stakeModes) {
      results.push(simulate(scored, spec, mode, bankroll));
    }
  }

  const flatPool = results.filter(
    (r) => r.stakeMode === "flat_2_50" && r.n >= minN
  );
  const byRoi = [...flatPool].sort(
    (a, b) => (b.roi ?? -999) - (a.roi ?? -999) || (b.n - a.n)
  );
  const byCalmar = [...flatPool].sort((a, b) => {
    const ac =
      a.calmar == null || !Number.isFinite(a.calmar) ? -Infinity : a.calmar;
    const bc =
      b.calmar == null || !Number.isFinite(b.calmar) ? -Infinity : b.calmar;
    if (bc !== ac) return bc - ac;
    return (b.roi ?? -999) - (a.roi ?? -999);
  });
  const byHit = [...flatPool]
    .filter((r) => r.n >= Math.max(minN, 20))
    .sort(
      (a, b) =>
        (b.hitRate ?? -1) - (a.hitRate ?? -1) || (b.roi ?? -999) - (a.roi ?? -999)
    );
  const byPnl = [...flatPool].sort(
    (a, b) => (b.pnl ?? -999) - (a.pnl ?? -999) || (b.roi ?? -999) - (a.roi ?? -999)
  );

  // Risk profiles (flat stake primary; include kelly variants of same filter)
  const conservativeCand = [...flatPool]
    .filter((r) => (r.hitRate ?? 0) >= 0.75 && r.maxDrawdown <= 40)
    .sort(
      (a, b) =>
        a.maxDrawdown - b.maxDrawdown ||
        (b.hitRate ?? 0) - (a.hitRate ?? 0) ||
        (b.roi ?? 0) - (a.roi ?? 0)
    )[0] ?? byHit[0];

  const balancedCand =
    [...byCalmar].find(
      (r) => r.n >= 25 && (r.roi ?? 0) > 0 && (r.hitRate ?? 0) >= 0.65
    ) ?? byCalmar[0];

  const aggressiveCand =
    [...byPnl].find((r) => (r.roi ?? 0) > 0.2 && r.n >= minN) ?? byPnl[0];

  const production = results.find(
    (r) => r.filterId === "prod_ovr70_rel60" && r.stakeMode === "flat_2_50"
  );

  function withStakeLadder(flat: SimResult | undefined) {
    if (!flat) return null;
    const ladder = results.filter(
      (r) => r.filterId === flat.filterId && r.n > 0
    );
    return { flat, ladder };
  }

  const report = {
    generatedAt: new Date().toISOString(),
    methodology: {
      model: "GLPM-CX walk-forward as-of primaries + expanding-day confidence",
      lines: "data/glpm/backtests/cx-walkforward/all-lines.jsonl",
      note: "Model probs/reliability are match-day as-of, not recomputed from today's live board. Pre-match odds only.",
      oddsWindow: { from: dates[0] ?? null, to: dates.at(-1) ?? null },
      bankrollStart: bankroll,
      minN,
      filterCombos: filters.length,
      scoredOddsRows: scored.length,
      uniqueOddsMatches: new Set(withOdds.map((l) => l.matchSmId)).size,
    },
    productionBaseline: production ?? null,
    profiles: {
      conservative: withStakeLadder(conservativeCand),
      balanced: withStakeLadder(balancedCand),
      aggressive: withStakeLadder(aggressiveCand),
    },
    top15ByRoiFlat: byRoi.slice(0, 15),
    top15ByCalmarFlat: byCalmar.slice(0, 15),
    top15ByHitRateFlat: byHit.slice(0, 15),
    top15ByPnlFlat: byPnl.slice(0, 15),
    allFlat: flatPool.sort(
      (a, b) => (b.roi ?? -999) - (a.roi ?? -999)
    ),
  };

  const outDir = path.join(process.cwd(), "data/glpm/backtests");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "value-filter-strategy-search.json");
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

  // Compact markdown report
  const md: string[] = [];
  md.push("# Value filter strategy search");
  md.push("");
  md.push(`Generated: ${report.generatedAt}`);
  md.push(
    `Odds window: **${report.methodology.oddsWindow.from} → ${report.methodology.oddsWindow.to}** (${report.methodology.uniqueOddsMatches} matches, ${report.methodology.scoredOddsRows} priced lines)`
  );
  md.push(
    `Model: as-of CX walk-forward (match-day ratings + expanding confidence). Flat stake €2.50 unless noted. Min n=${minN}.`
  );
  md.push(`Filter combos tested: **${filters.length}**`);
  md.push("");
  md.push("## Production baseline (OVR≥70 + Rel≥60)");
  if (production) {
    md.push(
      `| n | Hit % | ROI | P&L | Max DD | Avg odds | Avg edge | Avg EV |`
    );
    md.push(`|---:|---:|---:|---:|---:|---:|---:|---:|`);
    md.push(
      `| ${production.n} | ${((production.hitRate ?? 0) * 100).toFixed(1)}% | ${((production.roi ?? 0) * 100).toFixed(1)}% | €${production.pnl.toFixed(2)} | €${production.maxDrawdown.toFixed(2)} | ${production.avgOdds?.toFixed(2)} | ${production.avgEdgePct?.toFixed(1)}pp | ${production.avgEvPct?.toFixed(1)}% |`
    );
    md.push("");
    md.push("By week:");
    for (const w of production.byWeek) {
      md.push(
        `- Week of ${w.weekStart}: n=${w.n}, hit=${((w.hitRate ?? 0) * 100).toFixed(1)}%, ROI=${((w.roi ?? 0) * 100).toFixed(1)}%, P&L=€${w.pnl.toFixed(2)}`
      );
    }
  }
  md.push("");
  md.push("## Suggested risk profiles");
  for (const [name, bundle] of Object.entries(report.profiles)) {
    if (!bundle?.flat) continue;
    const f = bundle.flat;
    md.push(`### ${name}`);
    md.push(`**Filters:** ${f.label} (\`${f.filterId}\`)`);
    md.push("");
    md.push(
      `| Stake | n | Hit % | ROI | P&L | Max DD | Calmar | Avg odds |`
    );
    md.push(`|---|---:|---:|---:|---:|---:|---:|---:|`);
    for (const row of bundle.ladder) {
      md.push(
        `| ${row.stakeMode} | ${row.n} | ${((row.hitRate ?? 0) * 100).toFixed(1)}% | ${((row.roi ?? 0) * 100).toFixed(1)}% | €${row.pnl.toFixed(2)} | €${row.maxDrawdown.toFixed(2)} | ${row.calmar != null && Number.isFinite(row.calmar) ? row.calmar.toFixed(2) : "-"} | ${row.avgOdds?.toFixed(2) ?? "-"} |`
      );
    }
    md.push("");
    md.push("Weekly (flat €2.50):");
    for (const w of f.byWeek) {
      md.push(
        `- ${w.weekStart}: n=${w.n}, hit=${((w.hitRate ?? 0) * 100).toFixed(1)}%, ROI=${((w.roi ?? 0) * 100).toFixed(1)}%, P&L=€${w.pnl.toFixed(2)}`
      );
    }
    md.push("");
  }
  md.push("## Top 10 by flat ROI (n≥ min)");
  md.push(`| Filter | n | Hit % | ROI | P&L | Max DD | Avg odds |`);
  md.push(`|---|---:|---:|---:|---:|---:|---:|`);
  for (const r of byRoi.slice(0, 10)) {
    md.push(
      `| ${r.label} | ${r.n} | ${((r.hitRate ?? 0) * 100).toFixed(1)}% | ${((r.roi ?? 0) * 100).toFixed(1)}% | €${r.pnl.toFixed(2)} | €${r.maxDrawdown.toFixed(2)} | ${r.avgOdds?.toFixed(2)} |`
    );
  }
  md.push("");
  md.push("## Top 10 by Calmar (risk-adjusted)");
  md.push(`| Filter | n | Hit % | ROI | P&L | Max DD | Calmar |`);
  md.push(`|---|---:|---:|---:|---:|---:|---:|`);
  for (const r of byCalmar.slice(0, 10)) {
    md.push(
      `| ${r.label} | ${r.n} | ${((r.hitRate ?? 0) * 100).toFixed(1)}% | ${((r.roi ?? 0) * 100).toFixed(1)}% | €${r.pnl.toFixed(2)} | €${r.maxDrawdown.toFixed(2)} | ${r.calmar != null && Number.isFinite(r.calmar) ? r.calmar.toFixed(2) : "-"} |`
    );
  }

  const mdPath = path.join(process.cwd(), "data/reports/value-filter-strategy-search.md");
  fs.mkdirSync(path.dirname(mdPath), { recursive: true });
  fs.writeFileSync(mdPath, md.join("\n") + "\n");

  console.log(`\nWrote ${outPath}`);
  console.log(`Wrote ${mdPath}`);
  console.log("\n=== Profiles (flat) ===");
  for (const [name, bundle] of Object.entries(report.profiles)) {
    const f = bundle?.flat;
    if (!f) continue;
    console.log(
      `${name}: ${f.filterId} n=${f.n} hit=${((f.hitRate ?? 0) * 100).toFixed(1)}% roi=${((f.roi ?? 0) * 100).toFixed(1)}% pnl=${f.pnl.toFixed(2)} dd=${f.maxDrawdown.toFixed(2)}`
    );
  }
  console.log("\n=== Top 5 ROI flat ===");
  for (const r of byRoi.slice(0, 5)) {
    console.log(
      `${r.filterId}: n=${r.n} hit=${((r.hitRate ?? 0) * 100).toFixed(1)}% roi=${((r.roi ?? 0) * 100).toFixed(1)}% pnl=${r.pnl.toFixed(2)}`
    );
  }
}

main();
