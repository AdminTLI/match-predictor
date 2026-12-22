/**
 * Nested weekly strategy search on CX walk-forward lines.
 *
 * For week W, pick the best filter on weeks < W (min n, max Calmar), then bet W.
 * Also reports in-sample oracle (diagnostic only).
 *
 *   npx tsx scripts/value-filter-weekly-nested.ts
 *   npx tsx scripts/value-filter-weekly-nested.ts --lines data/glpm/backtests/cx-walkforward/all-lines.jsonl
 */
import fs from "fs";
import path from "path";
import { computeOvrSafety } from "../src/lib/value-opportunities/ovr-safety";
import { computeReliabilityScore } from "../src/lib/value-opportunities/score-v2";
import { suggestKellyStake } from "../src/lib/value-opportunities/kelly-stake";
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
import { GLPM_LEAGUE_META } from "../src/lib/glpm/live-scores/league-meta";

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

type StakeMode =
  | "flat_2_50"
  | "flat_10"
  | "flat_25"
  | "kelly_eighth"
  | "kelly_quarter"
  | "kelly_half"
  | "kelly_live"
  | "kelly_5pct";

type FamilyGate = "all" | "handicap_dc" | "no_goals";

type Strat = {
  id: string;
  label: string;
  filters: ValueOpportunityFiltersState;
  familyGate: FamilyGate;
  matchCap: number;
};

function argValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  return idx < 0 ? null : process.argv[idx + 1] ?? null;
}

function weekStart(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function base(patch: Partial<ValueOpportunityFiltersState>): ValueOpportunityFiltersState {
  return {
    ...DEFAULT_VALUE_FILTERS,
    requireBookOdds: true,
    bankroll: "1000",
    ...patch,
  };
}

function familyOk(family: string, gate: FamilyGate): boolean {
  if (gate === "all") return true;
  if (gate === "handicap_dc") {
    return (
      family === "european_handicap" ||
      family === "asian_handicap" ||
      family === "double_chance"
    );
  }
  return family !== "btts" && family !== "goals_over_under";
}

function buildStrats(): Strat[] {
  const out: Strat[] = [];
  const push = (
    id: string,
    label: string,
    patch: Partial<ValueOpportunityFiltersState>,
    familyGate: FamilyGate = "all",
    matchCap = 99
  ) => {
    out.push({ id, label, filters: base(patch), familyGate, matchCap });
  };

  push("prod_ovr70_rel60", "OVR≥70 + Rel≥60", { ovrMin: "70", reliabilityMin: "60" });
  push("prod_ovr70_rel70", "OVR≥70 + Rel≥70", { ovrMin: "70", reliabilityMin: "70" });
  push("balanced", "Bet + Mod/Strong + edge≥5%", {
    actions: ["bet"],
    tiers: ["moderate", "strong"],
    modelEdgeMin: "5",
  });
  push("balanced_cap2", "Balanced cap 2/match", {
    actions: ["bet"],
    tiers: ["moderate", "strong"],
    modelEdgeMin: "5",
  }, "all", 2);
  push("eh_ah_dc", "EH/AH/DC + OVR70 Rel60", { ovrMin: "70", reliabilityMin: "60" }, "handicap_dc", 2);
  push("ovr75_rel70", "OVR≥75 + Rel≥70", { ovrMin: "75", reliabilityMin: "70" });
  push("ovr80_rel70", "OVR≥80 + Rel≥70", { ovrMin: "80", reliabilityMin: "70" });
  push("ovr70_rel60_odds140", "OVR70 Rel60 odds≥1.40", {
    ovrMin: "70",
    reliabilityMin: "60",
    marketOddsMin: "1.40",
  });
  push("ovr70_rel70_odds140", "OVR70 Rel70 odds≥1.40", {
    ovrMin: "70",
    reliabilityMin: "70",
    marketOddsMin: "1.40",
  });
  push("ovr70_rel60_odds150_cap2", "OVR70 Rel60 odds≥1.50 cap2", {
    ovrMin: "70",
    reliabilityMin: "60",
    marketOddsMin: "1.50",
  }, "all", 2);
  push("bet_edge8_rel60", "Bet edge≥8 Rel≥60", {
    actions: ["bet"],
    modelEdgeMin: "8",
    reliabilityMin: "60",
  });
  push("no_goals_ovr70_rel60", "No BTTS/OU OVR70 Rel60", {
    ovrMin: "70",
    reliabilityMin: "60",
  }, "no_goals", 2);

  for (const o of [60, 70, 75, 80, 85]) {
    for (const r of [50, 60, 65, 70, 75, 80]) {
      push(`ovr${o}_rel${r}`, `OVR≥${o}+Rel≥${r}`, {
        ovrMin: String(o),
        reliabilityMin: String(r),
      });
    }
  }
  for (const minOdds of ["1.20", "1.30", "1.40", "1.50", "1.70", "1.90"]) {
    push(
      `prod_min${minOdds.replace(".", "")}`,
      `OVR70 Rel60 odds≥${minOdds}`,
      { ovrMin: "70", reliabilityMin: "60", marketOddsMin: minOdds },
      "all",
      2
    );
  }
  for (const e of [0, 3, 5, 8, 10]) {
    push(`ovr70_rel60_e${e}`, `OVR70 Rel60 edge≥${e}`, {
      ovrMin: "70",
      reliabilityMin: "60",
      modelEdgeMin: String(e),
    });
  }
  for (const maxOdds of ["2.00", "2.20", "3.00"]) {
    push(
      `ovr70_rel60_max${maxOdds.replace(".", "")}`,
      `OVR70 Rel60 odds≤${maxOdds} cap2`,
      {
        ovrMin: "70",
        reliabilityMin: "60",
        marketOddsMax: maxOdds,
      },
      "all",
      2
    );
  }
  for (const cap of [1, 2, 4]) {
    push(
      `prod_cap${cap}`,
      `OVR70 Rel60 cap ${cap}/match`,
      { ovrMin: "70", reliabilityMin: "60" },
      "all",
      cap
    );
  }
  push("bet_watch_ovr70_rel60", "Bet+Watch OVR70 Rel60", {
    ovrMin: "70",
    reliabilityMin: "60",
    actions: ["bet", "watch"],
  });
  return out;
}

function scoreLines(lines: WfLine[]): ScoredBet[] {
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
      const line = lineByKey.get(`${row.matchSmId}|${row.marketKey}|${row.matchDate}`);
      if (!line || line.bookOdds == null) continue;
      const confidence = lookupConfidenceAsOf(row.marketKey, row.predictedProb, bucket.layer);
      const ovr = computeOvrSafety({ modelProb: line.modelProb, bookOdds: line.bookOdds });
      const reliability = computeReliabilityScore(confidence);
      const modelEdgePct =
        line.bookOdds > 1 ? (line.modelProb * line.bookOdds - 1) * 100 : null;
      const kelly = suggestKellyStake({
        modelProb: line.modelProb,
        decimalOdds: line.bookOdds,
        confidence,
        bankroll: 1000,
      });
      const histEdgePct = kelly != null ? (kelly.pUsed * line.bookOdds - 1) * 100 : null;
      const action = suggestValueAction({
        bookOdds: line.bookOdds,
        kelly,
        confidence,
        modelEdgePct,
        histEdgePct,
        marketKey: line.marketKey,
        leagueSmId: line.leagueSmId,
      }).action;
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

function stakeFor(bet: ScoredBet, mode: StakeMode, bankroll: number): number {
  if (bet.line.bookOdds == null || bet.line.bookOdds <= 1) return 0;
  if (mode === "flat_2_50") return 2.5;
  if (mode === "flat_10") return 10;
  if (mode === "flat_25") return 25;
  const live = bet.kellyFraction * bankroll;
  if (!(live > 0)) return 0;
  if (mode === "kelly_live") return live;
  if (mode === "kelly_half") return live * 0.5;
  if (mode === "kelly_quarter") return live * 0.25;
  if (mode === "kelly_eighth") return live * 0.125;
  return Math.min(live * (0.05 / 0.025), bankroll * 0.05);
}

function applyCap(bets: ScoredBet[], cap: number): ScoredBet[] {
  if (cap >= 99) return bets;
  const byMatch = new Map<number, ScoredBet[]>();
  for (const b of bets) {
    const list = byMatch.get(b.line.matchSmId) ?? [];
    list.push(b);
    byMatch.set(b.line.matchSmId, list);
  }
  const out: ScoredBet[] = [];
  for (const list of byMatch.values()) {
    list.sort((a, b) => (b.ovrScore ?? 0) - (a.ovrScore ?? 0));
    out.push(...list.slice(0, cap));
  }
  return out;
}

type Sim = {
  n: number;
  hits: number;
  staked: number;
  pnl: number;
  roi: number | null;
  hitRate: number | null;
  maxDd: number;
  calmar: number | null;
};

function simulate(
  bets: ScoredBet[],
  strat: Strat,
  mode: StakeMode,
  bankrollStart: number
): Sim {
  let matched = bets.filter((b) => {
    if (!familyOk(b.line.family, strat.familyGate)) return false;
    return rowMatchesFilters(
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
      strat.filters
    );
  });
  matched = applyCap(matched, strat.matchCap);
  matched.sort((a, b) =>
    a.line.matchDate === b.line.matchDate
      ? a.line.matchSmId - b.line.matchSmId
      : a.line.matchDate.localeCompare(b.line.matchDate)
  );

  let bankroll = bankrollStart;
  let peak = bankrollStart;
  let maxDd = 0;
  let staked = 0;
  let pnl = 0;
  let hits = 0;
  for (const bet of matched) {
    const stake = stakeFor(bet, mode, bankrollStart);
    if (!(stake > 0) || bet.line.bookOdds == null) continue;
    staked += stake;
    const profit = bet.line.hit ? stake * (bet.line.bookOdds - 1) : -stake;
    if (bet.line.hit) hits += 1;
    pnl += profit;
    bankroll += profit;
    peak = Math.max(peak, bankroll);
    maxDd = Math.max(maxDd, peak - bankroll);
  }
  const n = matched.length;
  const roi = staked > 0 ? pnl / staked : null;
  const hitRate = n > 0 ? hits / n : null;
  const calmar = maxDd > 0 ? pnl / maxDd : pnl > 0 ? 99 : null;
  return { n, hits, staked, pnl, roi, hitRate, maxDd, calmar };
}

function pickBest(train: ScoredBet[], strats: Strat[], mode: StakeMode): Strat {
  let best = strats[0]!;
  let bestScore = -Infinity;
  for (const s of strats) {
    const sim = simulate(train, s, mode, 1000);
    if (sim.n < 8) continue;
    const calmar = sim.calmar ?? -99;
    const roi = sim.roi ?? -99;
    const score = calmar * 2 + roi * 10 + Math.min(sim.n, 40) * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

function main() {
  const linesPath =
    argValue("--lines") ??
    path.join(process.cwd(), "data/glpm/backtests/cx-walkforward/all-lines.jsonl");
  if (!fs.existsSync(linesPath)) {
    throw new Error(`Missing ${linesPath} - run walk-forward recompute first`);
  }
  const allLines = fs
    .readFileSync(linesPath, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as WfLine)
    .filter((l) => l.seasonLabel !== "25/26");
  const scored = scoreLines(allLines).filter(
    (b) => b.line.bookOdds != null && b.line.bookOdds > 1
  );
  const weeks = [...new Set(scored.map((b) => weekStart(b.line.matchDate)))].sort();
  const strats = buildStrats();
  const modes: StakeMode[] = [
    "flat_2_50",
    "flat_10",
    "flat_25",
    "kelly_eighth",
    "kelly_quarter",
    "kelly_half",
    "kelly_live",
  ];

  const nestedWeeks: unknown[] = [];
  let nestedPnl = 0;
  let nestedStaked = 0;
  let nestedN = 0;
  let nestedHits = 0;
  let peak = 1000;
  let bank = 1000;
  let maxDd = 0;

  for (let i = 1; i < weeks.length; i++) {
    const w = weeks[i]!;
    const train = scored.filter((b) => weekStart(b.line.matchDate) < w);
    const test = scored.filter((b) => weekStart(b.line.matchDate) === w);
    const chosen = pickBest(train, strats, "flat_2_50");
    const sim = simulate(test, chosen, "flat_2_50", bank);
    nestedN += sim.n;
    nestedHits += sim.hits;
    nestedStaked += sim.staked;
    nestedPnl += sim.pnl;
    bank += sim.pnl;
    peak = Math.max(peak, bank);
    maxDd = Math.max(maxDd, peak - bank);
    nestedWeeks.push({
      week: w,
      strategy: chosen.id,
      label: chosen.label,
      ...sim,
    });
  }

  const inSample = strats.map((s) => ({
    id: s.id,
    label: s.label,
    familyGate: s.familyGate,
    matchCap: s.matchCap,
    flat250: simulate(scored, s, "flat_2_50", 1000),
    flat10: simulate(scored, s, "flat_10", 1000),
    flat25: simulate(scored, s, "flat_25", 1000),
    kellyQuarter: simulate(scored, s, "kelly_quarter", 1000),
    kellyLive: simulate(scored, s, "kelly_live", 1000),
  }));
  inSample.sort((a, b) => (b.flat250.calmar ?? -99) - (a.flat250.calmar ?? -99));

  const prod = strats.find((s) => s.id === "prod_ovr70_rel60")!;
  const byFamily: Record<string, Sim> = {};
  for (const fam of [...new Set(scored.map((b) => b.line.family))]) {
    const slice = scored.filter((b) => b.line.family === fam);
    byFamily[fam] = simulate(slice, prod, "flat_2_50", 1000);
  }
  const byLeague: Record<string, Sim> = {};
  for (const id of [...new Set(scored.map((b) => b.line.leagueSmId))]) {
    const slice = scored.filter((b) => b.line.leagueSmId === id);
    byLeague[GLPM_LEAGUE_META[id]?.name ?? String(id)] = simulate(
      slice,
      prod,
      "flat_2_50",
      1000
    );
  }

  const nestedRoi = nestedStaked > 0 ? nestedPnl / nestedStaked : null;
  const out = {
    generatedAt: new Date().toISOString(),
    lines: scored.length,
    matches: new Set(scored.map((b) => b.line.matchSmId)).size,
    weeks,
    nested: {
      n: nestedN,
      hits: nestedHits,
      hitRate: nestedN ? nestedHits / nestedN : null,
      staked: nestedStaked,
      pnl: nestedPnl,
      roi: nestedRoi,
      maxDd,
      weeks: nestedWeeks,
    },
    inSampleTop: inSample.slice(0, 25),
    production: {
      flat250: simulate(scored, prod, "flat_2_50", 1000),
      rel70: simulate(scored, strats.find((s) => s.id === "prod_ovr70_rel70")!, "flat_2_50", 1000),
      balanced: simulate(scored, strats.find((s) => s.id === "balanced")!, "flat_2_50", 1000),
      cap2: simulate(scored, strats.find((s) => s.id === "prod_cap2")!, "flat_2_50", 1000),
      odds140: simulate(scored, strats.find((s) => s.id === "ovr70_rel60_odds140")!, "flat_2_50", 1000),
      decFrom1: simulate(
        scored.filter((b) => b.line.matchDate >= "2026-12-01"),
        prod,
        "flat_2_50",
        1000
      ),
      decRel70: simulate(
        scored.filter((b) => b.line.matchDate >= "2026-12-01"),
        strats.find((s) => s.id === "prod_ovr70_rel70")!,
        "flat_2_50",
        1000
      ),
    },
    byFamily,
    byLeague,
    stakeModes: modes,
  };

  const dir = path.join(process.cwd(), "data/glpm/backtests/weekly-expanding");
  fs.mkdirSync(dir, { recursive: true });
  const jsonPath = path.join(dir, "nested-strategy-search.json");
  fs.writeFileSync(jsonPath, JSON.stringify(out, null, 2));
  console.log(JSON.stringify({ nested: out.nested, production: out.production, top: out.inSampleTop.slice(0, 8) }, null, 2));
  console.log(`Wrote ${jsonPath}`);
}

main();
