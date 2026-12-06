/**
 * Deep dive metrics for the value-filter P&L report / PDF.
 * Usage: npx tsx scripts/value-filter-pnl-deep.ts
 */
import fs from "fs";
import path from "path";
import { GLPM_LEAGUE_META } from "../src/lib/glpm/live-scores/league-meta";
import {
  DEFAULT_VALUE_FILTERS,
  rowMatchesFilters,
  type ValueOpportunityFiltersState,
} from "../src/lib/value-opportunities/row-filters";
import {
  KELLY_MAX_STAKE_FRACTION,
  suggestKellyStake,
} from "../src/lib/value-opportunities/kelly-stake";
import { computeOvrSafety } from "../src/lib/value-opportunities/ovr-safety";
import { computeReliabilityScore } from "../src/lib/value-opportunities/score-v2";
import { suggestValueAction } from "../src/lib/value-opportunities/value-action";
import {
  buildWalkForwardDayBuckets,
  lookupConfidenceAsOf,
  type BacktestEvalRow,
} from "../src/lib/value-opportunities/walkforward-confidence";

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

type Scored = {
  line: WfLine;
  ovr: number | null;
  rel: number;
  conf: ReturnType<typeof lookupConfidenceAsOf>;
  kelly: ReturnType<typeof suggestKellyStake> | null;
  modelEdgePct: number | null;
  histEdgePct: number | null;
  action: "pass" | "watch" | "bet";
  fairOdds: number | null;
};

type StakeMode = "flat" | "quarter" | "half" | "live" | "agg";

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

const FILTERS: Record<string, ValueOpportunityFiltersState> = {
  conservative: base({
    ovrMin: "70",
    reliabilityMin: "70",
    actions: ["bet"],
  }),
  baseline_ovr_rel: base({ ovrMin: "70", reliabilityMin: "70" }),
  balanced: base({
    actions: ["bet"],
    tiers: ["moderate", "strong"],
    modelEdgeMin: "5",
  }),
  bet_strong_hist3: base({
    actions: ["bet"],
    tiers: ["strong"],
    histEdge: "gte3",
  }),
  rel70: base({ reliabilityMin: "70" }),
  action_bet: base({ actions: ["bet"] }),
  ovr70: base({ ovrMin: "70" }),
  ovr80: base({ ovrMin: "80" }),
};

function readJsonl(filePath: string): WfLine[] {
  if (!fs.existsSync(filePath)) return [];
  return fs
    .readFileSync(filePath, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l) as WfLine);
}

function scoreSeason(lines: WfLine[]): Scored[] {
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
  const scored: Scored[] = [];
  for (const bucket of buckets) {
    for (const row of bucket.rows) {
      const line = lineByKey.get(
        `${row.matchSmId}|${row.marketKey}|${row.matchDate}`
      );
      if (!line) continue;
      const conf = lookupConfidenceAsOf(
        row.marketKey,
        row.predictedProb,
        bucket.layer
      );
      const ovr = computeOvrSafety({
        modelProb: line.modelProb,
        bookOdds: line.bookOdds,
      });
      const rel = computeReliabilityScore(conf);
      const kelly =
        line.bookOdds != null
          ? suggestKellyStake({
              modelProb: line.modelProb,
              decimalOdds: line.bookOdds,
              confidence: conf,
              bankroll: 1000,
            })
          : null;
      const modelEdgePct =
        line.bookOdds != null
          ? (line.modelProb * line.bookOdds - 1) * 100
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
              confidence: conf,
              modelEdgePct,
              histEdgePct,
              marketKey: line.marketKey,
              leagueSmId: line.leagueSmId,
            }).action
          : "pass";
      scored.push({
        line,
        ovr: ovr.ovrScore,
        rel: rel.reliabilityScore,
        conf,
        kelly,
        modelEdgePct,
        histEdgePct,
        action,
        fairOdds: line.modelProb > 0 ? 1 / line.modelProb : null,
      });
    }
  }
  return scored;
}

function matchesFilter(s: Scored, f: ValueOpportunityFiltersState): boolean {
  return rowMatchesFilters(
    {
      modelProb: s.line.modelProb,
      fairOdds: s.fairOdds,
      bookOdds: s.line.bookOdds,
      modelEdgePct: s.modelEdgePct,
      histEdgePct: s.histEdgePct,
      ovrScore: s.ovr,
      reliabilityScore: s.rel,
      confidence: s.conf,
      kelly: { fraction: s.kelly?.fraction ?? 0 },
      action: { action: s.action },
    },
    f
  );
}

function stakeFor(s: Scored, mode: StakeMode, bankroll: number): number {
  if (s.line.bookOdds == null || s.line.bookOdds <= 1) return 0;
  const frac = s.kelly?.fraction ?? 0;
  if (mode === "flat") return 2.5;
  if (mode === "live") return frac * bankroll;
  if (mode === "half") return frac * bankroll * 0.5;
  if (mode === "quarter") return frac * bankroll * 0.25;
  return Math.min(
    bankroll * 0.05,
    frac * bankroll * (0.05 / KELLY_MAX_STAKE_FRACTION)
  );
}

function simulate(picks: Scored[], mode: StakeMode) {
  const sorted = [...picks]
    .filter((p) => p.line.bookOdds != null)
    .sort(
      (a, b) =>
        a.line.matchDate.localeCompare(b.line.matchDate) ||
        a.line.matchSmId - b.line.matchSmId
    );

  let bankroll = 1000;
  let peak = 1000;
  let maxDd = 0;
  let staked = 0;
  let pnl = 0;
  let hits = 0;
  let oddsSum = 0;
  let placed = 0;
  const byDate: Record<string, { n: number; hits: number; pnl: number }> = {};
  const multiMatch: Record<number, number> = {};
  const equity: Array<{ date: string; bankroll: number; pnl: number }> = [
    { date: "start", bankroll: 1000, pnl: 0 },
  ];

  for (const p of sorted) {
    const stake = stakeFor(p, mode, bankroll);
    if (!(stake > 0) || p.line.bookOdds == null) continue;
    multiMatch[p.line.matchSmId] = (multiMatch[p.line.matchSmId] ?? 0) + 1;
    const profit = p.line.hit ? stake * (p.line.bookOdds - 1) : -stake;
    if (p.line.hit) hits += 1;
    staked += stake;
    pnl += profit;
    bankroll += profit;
    oddsSum += p.line.bookOdds;
    placed += 1;
    peak = Math.max(peak, bankroll);
    maxDd = Math.max(maxDd, peak - bankroll);
    const d = p.line.matchDate;
    const bucket = byDate[d] ?? { n: 0, hits: 0, pnl: 0 };
    bucket.n += 1;
    if (p.line.hit) bucket.hits += 1;
    bucket.pnl += profit;
    byDate[d] = bucket;
    equity.push({
      date: d,
      bankroll: Math.round(bankroll * 100) / 100,
      pnl: Math.round(pnl * 100) / 100,
    });
  }

  const dates = Object.keys(byDate).sort();
  const multi = Object.values(multiMatch).filter((c) => c > 1);
  const unitReturns: number[] = [];
  // recompute unit returns with fixed start bankroll approximation for sharpe
  let b = 1000;
  for (const p of sorted) {
    const stake = stakeFor(p, mode, b);
    if (!(stake > 0) || p.line.bookOdds == null) continue;
    const profit = p.line.hit ? stake * (p.line.bookOdds - 1) : -stake;
    unitReturns.push(profit / stake);
    b += profit;
  }
  const mean =
    unitReturns.length > 0
      ? unitReturns.reduce((a, x) => a + x, 0) / unitReturns.length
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

  return {
    n: placed,
    hits,
    hitRate: placed > 0 ? hits / placed : null,
    staked: Math.round(staked * 100) / 100,
    pnl: Math.round(pnl * 100) / 100,
    roi: staked > 0 ? pnl / staked : null,
    maxDd: Math.round(maxDd * 100) / 100,
    finalBankroll: Math.round(bankroll * 100) / 100,
    avgOdds: placed > 0 ? oddsSum / placed : null,
    sharpe,
    calmar: maxDd > 0 ? pnl / maxDd : pnl > 0 ? null : null,
    uniqueMatches: Object.keys(multiMatch).length,
    multiPickMatches: multi.length,
    avgPicksWhenMulti:
      multi.length > 0 ? multi.reduce((a, c) => a + c, 0) / multi.length : null,
    dateRange: dates.length ? ([dates[0], dates.at(-1)!] as [string, string]) : null,
    byDate,
    equity,
  };
}

function breakdown(picks: Scored[]) {
  type Agg = { n: number; hits: number; oddsSum: number; stakedProxy: number };
  const empty = (): Agg => ({ n: 0, hits: 0, oddsSum: 0, stakedProxy: 0 });
  const byFam: Record<string, Agg> = {};
  const byLeague: Record<string, Agg> = {};
  const byMarket: Record<string, Agg> = {};
  const byAction: Record<string, Agg> = {};
  const byTier: Record<string, Agg> = {};

  const add = (map: Record<string, Agg>, key: string, p: Scored) => {
    if (p.line.bookOdds == null) return;
    const a = map[key] ?? empty();
    a.n += 1;
    if (p.line.hit) a.hits += 1;
    a.oddsSum += p.line.bookOdds;
    a.stakedProxy += 1;
    map[key] = a;
  };

  for (const p of picks) {
    add(byFam, p.line.family, p);
    add(
      byLeague,
      GLPM_LEAGUE_META[p.line.leagueSmId]?.name ?? String(p.line.leagueSmId),
      p
    );
    add(byMarket, p.line.marketKey, p);
    add(byAction, p.action, p);
    add(byTier, p.conf.tier, p);
  }

  const fmt = (map: Record<string, Agg>) =>
    Object.fromEntries(
      Object.entries(map)
        .map(([k, v]) => [
          k,
          {
            n: v.n,
            hits: v.hits,
            hitRate: v.n > 0 ? v.hits / v.n : null,
            avgOdds: v.n > 0 ? v.oddsSum / v.n : null,
          },
        ])
        .sort((a, b) => (b[1] as { n: number }).n - (a[1] as { n: number }).n)
    );

  return {
    byFam: fmt(byFam),
    byLeague: fmt(byLeague),
    byMarket: fmt(byMarket),
    byAction: fmt(byAction),
    byTier: fmt(byTier),
  };
}

function noOddsDiagnostics(lines: WfLine[]) {
  const thresholds = [0.55, 0.6, 0.65, 0.7, 0.75, 0.8];
  const byThreshold: Record<
    string,
    { n: number; hits: number; hitRate: number | null }
  > = {};
  for (const t of thresholds) {
    const subset = lines.filter((l) => l.modelProb >= t);
    const hits = subset.filter((l) => l.hit).length;
    byThreshold[`p_ge_${t}`] = {
      n: subset.length,
      hits,
      hitRate: subset.length ? hits / subset.length : null,
    };
  }

  const hi = lines.filter((l) => l.modelProb >= 0.65);
  const byFam: Record<string, { n: number; hits: number }> = {};
  for (const l of hi) {
    const a = byFam[l.family] ?? { n: 0, hits: 0 };
    a.n += 1;
    if (l.hit) a.hits += 1;
    byFam[l.family] = a;
  }

  const byLeague: Record<string, { n: number; hits: number; matches: number }> =
    {};
  const matchSet: Record<string, Set<number>> = {};
  for (const l of lines) {
    const name =
      GLPM_LEAGUE_META[l.leagueSmId]?.name ?? String(l.leagueSmId);
    const a = byLeague[name] ?? { n: 0, hits: 0, matches: 0 };
    a.n += 1;
    if (l.hit) a.hits += 1;
    byLeague[name] = a;
    if (!matchSet[name]) matchSet[name] = new Set();
    matchSet[name]!.add(l.matchSmId);
  }
  for (const [name, set] of Object.entries(matchSet)) {
    byLeague[name]!.matches = set.size;
  }

  return {
    byThreshold,
    byFam_p65: Object.fromEntries(
      Object.entries(byFam).map(([k, v]) => [
        k,
        { n: v.n, hits: v.hits, hitRate: v.n ? v.hits / v.n : null },
      ])
    ),
    byLeagueAll: Object.fromEntries(
      Object.entries(byLeague).map(([k, v]) => [
        k,
        {
          lines: v.n,
          hits: v.hits,
          lineHitRate: v.n ? v.hits / v.n : null,
          matches: v.matches,
        },
      ])
    ),
  };
}

function main() {
  const wfDir = path.join(process.cwd(), "data/glpm/backtests/cx-walkforward");
  const all = readJsonl(path.join(wfDir, "all-lines.jsonl"));
  if (!all.length) throw new Error("Missing walk-forward lines");

  const summary = JSON.parse(
    fs.readFileSync(path.join(wfDir, "summary.json"), "utf8")
  );
  const oddsCov = JSON.parse(
    fs.readFileSync(
      path.join(process.cwd(), "data/glpm/backtests/odds-join-coverage.json"),
      "utf8"
    )
  );

  const s2526 = all.filter((l) => l.seasonLabel === "25/26");
  const s2627 = all.filter((l) => l.seasonLabel === "26/27");
  const oddsDates = s2627
    .filter((l) => l.bookOdds != null)
    .map((l) => l.matchDate)
    .sort();

  console.log("Scoring 26/27 walk-forward confidence…");
  const scored2627 = scoreSeason(s2627);
  const oddsScored = scored2627.filter((s) => s.line.bookOdds != null);
  console.log(`Odds-backed scored rows: ${oddsScored.length}`);

  const filtersOut: Record<string, unknown> = {};
  for (const [name, f] of Object.entries(FILTERS)) {
    const picks = oddsScored.filter((s) => matchesFilter(s, f));
    const keepEquity =
      name === "conservative" ||
      name === "balanced" ||
      name === "baseline_ovr_rel";
    const modes = {
      flat: simulate(picks, "flat"),
      quarter: simulate(picks, "quarter"),
      half: simulate(picks, "half"),
      live: simulate(picks, "live"),
      agg: simulate(picks, "agg"),
    };
    if (!keepEquity) {
      for (const m of Object.values(modes)) {
        delete (m as { equity?: unknown }).equity;
        delete (m as { byDate?: unknown }).byDate;
      }
    }
    filtersOut[name] = {
      label: name,
      nPicks: picks.length,
      stakeModes: modes,
      breakdown: breakdown(picks),
    };
  }

  const deep = {
    generatedAt: new Date().toISOString(),
    bankrollStart: 1000,
    methodology: {
      algorithm: "GLPM-CX current calibration (walkforward-predict)",
      form: "skipped (--skip-form) for runtime",
      confidence: "within-season expanding day window",
      seasonsIsolated: true,
      markets:
        "1X2, BTTS, O/U 0.5-3.5, DC, AH, EH only (PropLine board markets)",
      oddsBooks: "Toto preferred; Pinnacle AH/EH/DC fill; pre-match only",
    },
    coverage: {
      walkforward: summary,
      oddsJoin: {
        finishedMatches: oddsCov.finishedMatches,
        matchesWithOdds: oddsCov.matchesWithOdds,
        indexEntries: oddsCov.indexEntries,
        seasonSplit: oddsCov.seasonSplit,
        linkedById: oddsCov.linkedById,
        linkedByFuzzy: oddsCov.linkedByFuzzy,
      },
      lines2526: s2526.length,
      lines2627: s2627.length,
      oddsLines2627: s2627.filter((l) => l.bookOdds != null).length,
      uniqueOddsMatches2627: new Set(
        s2627.filter((l) => l.bookOdds != null).map((l) => l.matchSmId)
      ).size,
      oddsDateRange2627: oddsDates.length
        ? [oddsDates[0], oddsDates.at(-1)]
        : null,
    },
    noOdds2526: noOddsDiagnostics(s2526),
    noOdds2627: noOddsDiagnostics(s2627),
    filters: filtersOut,
    recommendation: {
      primaryProfile: "balanced",
      primaryFilters:
        "Action=Bet, Confidence Moderate+Strong, Model edge ≥5%, require book odds",
      safetyGate:
        "OVR ≥70 + Reliability ≥70 (+ Action=Bet) for maximum Calmar / lowest DD",
      avoidDefault: "OVR ≥70 without Reliability",
      staking:
        "Week 1 flat €2.50; weeks 2-4 half-Kelly of live rule if tracking",
    },
  };

  const outPath = path.join(
    process.cwd(),
    "data/glpm/backtests/value-filter-pnl-deep.json"
  );
  fs.writeFileSync(outPath, JSON.stringify(deep, null, 2));
  console.log(`Wrote ${outPath}`);

  const cons = (filtersOut.conservative as { stakeModes: { live: unknown } })
    .stakeModes.live;
  const bal = (filtersOut.balanced as { stakeModes: { live: unknown } })
    .stakeModes.live;
  console.log(
    JSON.stringify(
      {
        conservativeLive: cons,
        balancedLive: bal,
        oddsDateRange: deep.coverage.oddsDateRange2627,
        p70_2526: deep.noOdds2526.byThreshold["p_ge_0.7"],
      },
      null,
      2
    )
  );
}

main();
