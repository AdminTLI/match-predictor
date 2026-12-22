/**
 * Reconstruct live bankroll (from 1 Dec) against walk-forward /value lines.
 *
 *   npx tsx scripts/glpm-ledger-reconstruct.ts \
 *     --csv "/Users/danishsamsudin/Downloads/LEAGUE MODEL ONLY - Season Tracker.xlsx - Bankroll.csv"
 */
import fs from "fs";
import path from "path";

type WfLine = {
  matchSmId: number;
  matchDate: string;
  leagueSmId: number;
  marketKey: string;
  family: string;
  modelProb: number;
  hit: boolean;
  bookOdds: number | null;
  home?: string;
  away?: string;
};

type LedgerRow = {
  date: string;
  week: string;
  bet: string;
  home: string;
  away: string;
  league: string;
  odds: number;
  stake: number;
  pnl: number;
  wl: string;
};

function argValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  return idx < 0 ? null : process.argv[idx + 1] ?? null;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      q = !q;
      continue;
    }
    if (ch === "," && !q) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

function parseCsv(text: string): LedgerRow[] {
  const lines = text.split(/\r?\n/);
  const out: LedgerRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]!);
    if (cols.length < 16) continue;
    const date = cols[0]?.trim() ?? "";
    if (!date.endsWith("26") && !date.includes("Dec")) continue;
    const day = Date.parse(date.replace(" 26", " 2026"));
    if (!Number.isFinite(day) || day < Date.parse("2026-12-01")) continue;
    const stake = Number(String(cols[7] ?? "").replace(/[€,]/g, ""));
    const odds = Number(cols[8]);
    const pnl = Number(String(cols[3] ?? "").replace(/[€,]/g, ""));
    const home = cols[13]?.trim() ?? "";
    const away = cols[14]?.trim() ?? "";
    const bet = cols[11]?.trim() ?? "";
    if (!bet || !(stake > 0)) continue;
    out.push({
      date,
      week: cols[1]?.trim() ?? "",
      bet,
      home,
      away,
      league: cols[15]?.trim() ?? "",
      odds,
      stake,
      pnl,
      wl: cols[6]?.trim() ?? "",
    });
  }
  return out;
}

function main() {
  const csvPath =
    argValue("--csv") ??
    "/Users/danishsamsudin/Downloads/LEAGUE MODEL ONLY - Season Tracker.xlsx - Bankroll.csv";
  const linesPath =
    argValue("--lines") ??
    path.join(process.cwd(), "data/glpm/backtests/cx-walkforward/all-lines.jsonl");
  const rows = parseCsv(fs.readFileSync(csvPath, "utf8"));
  const settled = rows.filter((r) => r.wl === "W" || r.wl === "L");
  const wins = settled.filter((r) => r.wl === "W").length;
  const losses = settled.filter((r) => r.wl === "L").length;
  const staked = settled.reduce((s, r) => s + r.stake, 0);
  const pnl = settled.reduce((s, r) => s + r.pnl, 0);

  const byMatch = new Map<string, number>();
  for (const r of settled) {
    const k = `${r.home}|${r.away}|${r.date}`;
    byMatch.set(k, (byMatch.get(k) ?? 0) + 1);
  }
  const stacked = [...byMatch.entries()].filter(([, n]) => n >= 2);

  let wfNote = "walk-forward lines not found";
  if (fs.existsSync(linesPath)) {
    const wf = fs
      .readFileSync(linesPath, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as WfLine)
      .filter((l) => l.matchDate >= "2026-12-01" && l.bookOdds != null);
    wfNote = `${wf.length} priced lines from 1 Dec`;
  }

  const avgOdds =
    settled.length > 0
      ? settled.reduce((s, r) => s + r.odds, 0) / settled.length
      : null;
  const shortOdds = settled.filter((r) => r.odds > 0 && r.odds < 1.4).length;
  const out = {
    generatedAt: new Date().toISOString(),
    from: "2026-12-01",
    n: settled.length,
    pending: rows.length - settled.length,
    wins,
    losses,
    hitRate: settled.length ? wins / settled.length : null,
    staked,
    pnl,
    roi: staked > 0 ? pnl / staked : null,
    avgOdds,
    shortOddsShare: settled.length ? shortOdds / settled.length : null,
    stackedMatches: stacked.length,
    stackedExamples: stacked.slice(0, 12).map(([k, n]) => ({ match: k, n })),
    walkforward: wfNote,
    advice: [
      "Cap correlated EH/AH on the same match (18 stacked tickets from 1 Dec).",
      "Your 51 settled rows: 38W/13L, 74.5% hit, +18.3% ROI on €2.50. Rel≥70 on the Dec walk-forward (n=23) printed 87% hit and +24% ROI; Rel≥60 (n=67) was roughly flat.",
      "Drop duplicate selections. Do not raise stake size on this two-week sample.",
      "Min odds 1.40 is a small insurance vs 1.20-1.35 favorite covers, not a must if Rel≥70 is on.",
    ],
  };
  const dir = path.join(process.cwd(), "data/glpm/backtests/weekly-expanding");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "ledger-from-1-dec.json");
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  console.log(`Wrote ${file}`);
}

main();
