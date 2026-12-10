/**
 * Compare OVR≥70 + Rel≥60 P&L on archived vs current CX walk-forward lines.
 *
 * Usage:
 *   npx tsx scripts/compare-ovr70-rel60-pnl.ts
 *   npx tsx scripts/compare-ovr70-rel60-pnl.ts --old data/glpm/backtests/cx-walkforward-2026-12-06/all-lines.jsonl
 *   npx tsx scripts/compare-ovr70-rel60-pnl.ts --new data/glpm/backtests/cx-walkforward/all-lines.jsonl
 */
import fs from "fs";
import path from "path";
import { GLPM_LEAGUE_META } from "../src/lib/glpm/live-scores/league-meta";
import { computeOvrSafety } from "../src/lib/value-opportunities/ovr-safety";
import { computeReliabilityScore } from "../src/lib/value-opportunities/score-v2";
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

type PickRow = {
  matchDate: string;
  matchSmId: number;
  league: string;
  family: string;
  marketKey: string;
  modelProb: number;
  bookOdds: number;
  ovr: number;
  rel: number;
  edge: number;
  ev: number;
  hit: boolean;
  pnlFlat: number;
};

type Aggregate = {
  label: string;
  source: string;
  n: number;
  hits: number;
  hitRate: number | null;
  staked: number;
  pnl: number;
  roi: number | null;
  avgOdds: number | null;
  avgEdge: number | null;
  avgEv: number | null;
  uniqueMatches: number;
  dateMin: string | null;
  dateMax: string | null;
  byFamily: Record<string, { n: number; hits: number; hitRate: number | null; roi: number | null }>;
  byLeague: Record<string, { n: number; hits: number; hitRate: number | null; roi: number | null }>;
  byWeek: Record<string, { n: number; hits: number; hitRate: number | null; roi: number | null; pnl: number }>;
};

const FLAT_STAKE = 2.5;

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

function weekBucket(date: string): string {
  // ISO week start (Mon) for grouping last week vs this week.
  const d = new Date(`${date}T12:00:00Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function scoreLane(lines: WfLine[], label: string, source: string): {
  agg: Aggregate;
  picks: PickRow[];
} {
  // Match value-filter-pnl-grid: expanding-day confidence from all lines,
  // then apply OVR/Rel gate only on odds-backed 26/27 rows.
  const seasonLines = lines.filter((l) => l.seasonLabel === "26/27");
  const evalRows: BacktestEvalRow[] = seasonLines.map((l) => ({
    matchSmId: l.matchSmId,
    matchDate: l.matchDate,
    marketKey: l.marketKey,
    predictedProb: l.modelProb,
    hit: l.hit,
    leagueSmId: l.leagueSmId,
  }));
  const buckets = buildWalkForwardDayBuckets(evalRows);
  const lineByKey = new Map(
    seasonLines.map((l) => [`${l.matchSmId}|${l.marketKey}|${l.matchDate}`, l] as const)
  );

  const picks: PickRow[] = [];
  for (const bucket of buckets) {
    for (const row of bucket.rows) {
      const line = lineByKey.get(
        `${row.matchSmId}|${row.marketKey}|${row.matchDate}`
      );
      if (!line) continue;
      if (
        line.bookOdds == null ||
        !Number.isFinite(line.bookOdds) ||
        line.bookOdds <= 1
      ) {
        continue;
      }
      const conf = lookupConfidenceAsOf(
        row.marketKey,
        row.predictedProb,
        bucket.layer
      );
      const rel = computeReliabilityScore(conf).reliabilityScore;
      const ovr = computeOvrSafety({
        modelProb: line.modelProb,
        bookOdds: line.bookOdds,
      }).ovrScore;
      if (ovr == null || ovr < 70 || rel < 60) continue;

      const marketProb = 1 / line.bookOdds;
      const edge = line.modelProb - marketProb;
      const ev = line.modelProb * line.bookOdds - 1;
      const pnlFlat = line.hit ? FLAT_STAKE * (line.bookOdds - 1) : -FLAT_STAKE;
      picks.push({
        matchDate: line.matchDate,
        matchSmId: line.matchSmId,
        league: GLPM_LEAGUE_META[line.leagueSmId]?.name ?? String(line.leagueSmId),
        family: line.family,
        marketKey: line.marketKey,
        modelProb: line.modelProb,
        bookOdds: line.bookOdds,
        ovr,
        rel,
        edge,
        ev,
        hit: line.hit,
        pnlFlat,
      });
    }
  }

  const staked = picks.length * FLAT_STAKE;
  const pnl = picks.reduce((s, p) => s + p.pnlFlat, 0);
  const hits = picks.filter((p) => p.hit).length;
  const avgOdds =
    picks.length > 0
      ? picks.reduce((s, p) => s + p.bookOdds, 0) / picks.length
      : null;
  const avgEdge =
    picks.length > 0 ? picks.reduce((s, p) => s + p.edge, 0) / picks.length : null;
  const avgEv =
    picks.length > 0 ? picks.reduce((s, p) => s + p.ev, 0) / picks.length : null;

  const byFamily: Aggregate["byFamily"] = {};
  const byLeague: Aggregate["byLeague"] = {};
  const byWeek: Aggregate["byWeek"] = {};

  for (const p of picks) {
    for (const [map, key] of [
      [byFamily, p.family] as const,
      [byLeague, p.league] as const,
    ]) {
      const cur = map[key] ?? { n: 0, hits: 0, hitRate: null, roi: null };
      cur.n += 1;
      if (p.hit) cur.hits += 1;
      map[key] = cur;
    }
    const wk = weekBucket(p.matchDate);
    const w = byWeek[wk] ?? { n: 0, hits: 0, hitRate: null, roi: null, pnl: 0 };
    w.n += 1;
    if (p.hit) w.hits += 1;
    w.pnl += p.pnlFlat;
    byWeek[wk] = w;
  }

  for (const map of [byFamily, byLeague]) {
    for (const row of Object.values(map)) {
      row.hitRate = row.n ? row.hits / row.n : null;
      const stake = row.n * FLAT_STAKE;
      const groupPnl = picks
        .filter((p) =>
          map === byFamily
            ? p.family in map &&
              Object.keys(map).includes(p.family) &&
              false
            : false
        )
        .reduce((s, p) => s + p.pnlFlat, 0);
      void groupPnl;
      // recompute properly below
    }
  }

  for (const [key, row] of Object.entries(byFamily)) {
    const group = picks.filter((p) => p.family === key);
    const groupPnl = group.reduce((s, p) => s + p.pnlFlat, 0);
    row.hitRate = row.n ? row.hits / row.n : null;
    row.roi = row.n ? groupPnl / (row.n * FLAT_STAKE) : null;
  }
  for (const [key, row] of Object.entries(byLeague)) {
    const group = picks.filter((p) => p.league === key);
    const groupPnl = group.reduce((s, p) => s + p.pnlFlat, 0);
    row.hitRate = row.n ? row.hits / row.n : null;
    row.roi = row.n ? groupPnl / (row.n * FLAT_STAKE) : null;
  }
  for (const row of Object.values(byWeek)) {
    row.hitRate = row.n ? row.hits / row.n : null;
    row.roi = row.n ? row.pnl / (row.n * FLAT_STAKE) : null;
  }

  const dates = picks.map((p) => p.matchDate).sort();
  return {
    agg: {
      label,
      source,
      n: picks.length,
      hits,
      hitRate: picks.length ? hits / picks.length : null,
      staked,
      pnl,
      roi: staked ? pnl / staked : null,
      avgOdds,
      avgEdge,
      avgEv,
      uniqueMatches: new Set(picks.map((p) => p.matchSmId)).size,
      dateMin: dates[0] ?? null,
      dateMax: dates[dates.length - 1] ?? null,
      byFamily,
      byLeague,
      byWeek,
    },
    picks,
  };
}

function main() {
  const oldPath =
    argValue("--old") ??
    path.join(
      process.cwd(),
      "data/glpm/backtests/cx-walkforward-2026-12-06/all-lines.jsonl"
    );
  const newPath =
    argValue("--new") ??
    path.join(process.cwd(), "data/glpm/backtests/cx-walkforward/all-lines.jsonl");
  const outPath =
    argValue("--out") ??
    path.join(
      process.cwd(),
      "data/glpm/backtests/ovr70-rel60-old-vs-new.json"
    );

  const oldLines = readJsonl(oldPath);
  const newExists = fs.existsSync(newPath);
  const newIsSameAsOld =
    path.resolve(newPath) === path.resolve(oldPath) ||
    (newExists &&
      fs.existsSync(
        path.join(process.cwd(), "data/glpm/backtests/cx-walkforward/summary.json")
      ) &&
      JSON.parse(
        fs.readFileSync(
          path.join(process.cwd(), "data/glpm/backtests/cx-walkforward/summary.json"),
          "utf8"
        )
      ).generatedAt?.startsWith("2026-12-06"));

  const old = scoreLane(oldLines, "OLD (pre filled-xG walkforward)", oldPath);
  let neu: ReturnType<typeof scoreLane> | null = null;
  if (newExists && !newIsSameAsOld) {
    const newLines = readJsonl(newPath);
    // If new file still looks identical to archived old (same first/last line count
    // and same generated summary), skip duplicate.
    const newSummaryPath = path.join(
      process.cwd(),
      "data/glpm/backtests/cx-walkforward/summary.json"
    );
    const summary = fs.existsSync(newSummaryPath)
      ? JSON.parse(fs.readFileSync(newSummaryPath, "utf8"))
      : null;
    if (summary?.generatedAt && !String(summary.generatedAt).startsWith("2026-12-06")) {
      neu = scoreLane(newLines, "NEW (filled-xG walkforward)", newPath);
    }
  }

  const overlapKeys = (picks: PickRow[]) =>
    new Set(picks.map((p) => `${p.matchSmId}|${p.marketKey}`));
  const oldKeys = overlapKeys(old.picks);
  const newKeys = neu ? overlapKeys(neu.picks) : new Set<string>();
  const shared = [...oldKeys].filter((k) => newKeys.has(k)).length;
  const onlyOld = [...oldKeys].filter((k) => !newKeys.has(k)).length;
  const onlyNew = [...newKeys].filter((k) => !oldKeys.has(k)).length;

  const oldSameWindow = old.picks.filter(
    (p) => p.matchDate >= "2026-12-02" && p.matchDate <= "2026-12-05"
  );
  const newSameWindow = (neu?.picks ?? []).filter(
    (p) => p.matchDate >= "2026-12-02" && p.matchDate <= "2026-12-05"
  );
  const newThisWeek = (neu?.picks ?? []).filter(
    (p) => p.matchDate >= "2026-12-07" && p.matchDate <= "2026-12-10"
  );

  function flatAgg(picks: PickRow[], label: string): Aggregate {
    const staked = picks.length * FLAT_STAKE;
    const pnl = picks.reduce((s, p) => s + p.pnlFlat, 0);
    const hits = picks.filter((p) => p.hit).length;
    const dates = picks.map((p) => p.matchDate).sort();
    return {
      label,
      source: "window-slice",
      n: picks.length,
      hits,
      hitRate: picks.length ? hits / picks.length : null,
      staked,
      pnl,
      roi: staked ? pnl / staked : null,
      avgOdds:
        picks.length > 0
          ? picks.reduce((s, p) => s + p.bookOdds, 0) / picks.length
          : null,
      avgEdge:
        picks.length > 0
          ? picks.reduce((s, p) => s + p.edge, 0) / picks.length
          : null,
      avgEv:
        picks.length > 0
          ? picks.reduce((s, p) => s + p.ev, 0) / picks.length
          : null,
      uniqueMatches: new Set(picks.map((p) => p.matchSmId)).size,
      dateMin: dates[0] ?? null,
      dateMax: dates[dates.length - 1] ?? null,
      byFamily: {},
      byLeague: {},
      byWeek: {},
    };
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    criteria: { ovrMin: 70, reliabilityMin: 60, stake: FLAT_STAKE, season: "26/27" },
    old: old.agg,
    new: neu?.agg ?? null,
    sameWindowDec2to5: {
      old: flatAgg(oldSameWindow, "OLD Dec 2-5"),
      new: flatAgg(newSameWindow, "NEW Dec 2-5"),
    },
    thisWeekDec7to10: flatAgg(newThisWeek, "NEW Dec 7-10"),
    pickOverlap: { shared, onlyOld, onlyNew },
    note: neu
      ? "Both lanes scored with identical OVR/Rel formulas; model probs differ by walkforward inputs (filled season xG / retrained primaries). NEW also has more odds history through Dec 9."
      : "NEW walkforward not ready yet (summary still Dec 6 or missing). Old lane only.",
    oldPickSample: old.picks.slice(0, 25),
    newPickSample: neu?.picks.slice(0, 25) ?? [],
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify({ old: old.agg, new: neu?.agg ?? null }, null, 2));
  console.log(`Wrote ${outPath}`);
}

main();
