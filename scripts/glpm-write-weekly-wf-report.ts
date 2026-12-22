/**
 * Compose the expanding-window WF markdown report from JSON artifacts.
 */
import fs from "node:fs";
import path from "node:path";

function readJson(p: string): Record<string, unknown> | null {
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, unknown>;
}

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  return `${(n * 100).toFixed(1)}%`;
}

function money(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  const sign = n >= 0 ? "+" : "";
  return `${sign}€${n.toFixed(2)}`;
}

function main() {
  const dir = path.join(process.cwd(), "data/glpm/backtests/weekly-expanding");
  const nested = readJson(path.join(dir, "nested-strategy-search.json"));
  const ledger = readJson(path.join(dir, "ledger-from-1-dec.json"));
  const iso = readJson(path.join(dir, "isotonic-calibrator.json"));
  const coverage = readJson(path.join(dir, "coverage-audit.json"));
  const wfSummary = readJson(
    path.join(process.cwd(), "data/glpm/backtests/cx-walkforward/summary.json")
  );

  const n = nested as {
    nested?: {
      n: number;
      hits: number;
      hitRate: number | null;
      staked: number;
      pnl: number;
      roi: number | null;
      maxDd: number;
      weeks: Array<{ week: string; strategy: string; n: number; hitRate: number | null; roi: number | null; pnl: number }>;
    };
    production?: Record<string, { n: number; hitRate: number | null; roi: number | null; pnl: number; maxDd: number }>;
    inSampleTop?: Array<{ id: string; label: string; flat250: { n: number; hitRate: number | null; roi: number | null; calmar: number | null } }>;
    byFamily?: Record<string, { n: number; hitRate: number | null; roi: number | null }>;
    byLeague?: Record<string, { n: number; hitRate: number | null; roi: number | null }>;
  };

  const prod = n.production ?? {};
  const nestedBlock = n.nested;
  const top = n.inSampleTop ?? [];

  const lines: string[] = [];
  lines.push("# GLPM expanding-window weekly walk-forward");
  lines.push("");
  lines.push(`Generated: **${new Date().toISOString().slice(0, 10)}**`);
  lines.push("");
  lines.push("Protocol: engines and xG overlay trained on matches with `match_date` strictly before each ISO week start. Reliability is expanding-day. Odds prefer Toto, then Pinnacle handicaps, then OddsPortal consensus. Joined prices that disagree with the model (inverted EH/AH or >50% raw edge) are dropped.");
  lines.push("");
  lines.push("## Coverage");
  lines.push("");
  if (wfSummary) {
    lines.push(`- Walk-forward lines: ${wfSummary.totalLines ?? "-"}`);
    lines.push(`- Matches: ${wfSummary.matches ?? "-"}`);
    lines.push(`- Lines with odds: ${wfSummary.withOdds ?? "-"}`);
  }
  if (coverage) {
    lines.push(`- Finished 26/27 matches in audit: ${coverage.finishedMatches ?? "-"}`);
    lines.push(`- Odds snapshot rows: ${coverage.oddsRows ?? "-"}`);
  }
  lines.push("");
  lines.push("## Nested weekly strategy (the honest test)");
  lines.push("");
  if (nestedBlock) {
    lines.push(`Each week W, the filter is chosen on weeks before W, then locked on week W.`);
    lines.push("");
    lines.push(`| Metric | Nested locked |`);
    lines.push(`|---|---:|`);
    lines.push(`| n | ${nestedBlock.n} |`);
    lines.push(`| Hit rate | ${pct(nestedBlock.hitRate)} |`);
    lines.push(`| ROI | ${pct(nestedBlock.roi)} |`);
    lines.push(`| P&L | ${money(nestedBlock.pnl)} |`);
    lines.push(`| Max DD | ${money(-Math.abs(nestedBlock.maxDd))} |`);
    lines.push("");
    lines.push("### Week by week");
    lines.push("");
    lines.push("| Week | Locked strategy | n | Hit | ROI | P&L |");
    lines.push("|---|---|---:|---:|---:|---:|");
    for (const w of nestedBlock.weeks ?? []) {
      lines.push(
        `| ${w.week} | ${w.strategy} | ${w.n} | ${pct(w.hitRate)} | ${pct(w.roi)} | ${money(w.pnl)} |`
      );
    }
  } else {
    lines.push("Nested search JSON missing. Run `npm run glpm:weekly-nested-search`.");
  }
  lines.push("");
  lines.push("## Production-like filters (in-sample, diagnostic only)");
  lines.push("");
  lines.push("| Filter | n | Hit | ROI | P&L | Max DD |");
  lines.push("|---|---:|---:|---:|---:|---:|");
  for (const [k, v] of Object.entries(prod)) {
    lines.push(
      `| ${k} | ${v.n} | ${pct(v.hitRate)} | ${pct(v.roi)} | ${money(v.pnl)} | ${money(-Math.abs(v.maxDd))} |`
    );
  }
  lines.push("");
  lines.push("## Strongest in-sample cells (do not ship unless nested agrees)");
  lines.push("");
  lines.push("| Strategy | n | Hit | ROI | Calmar |");
  lines.push("|---|---:|---:|---:|---:|");
  for (const s of top.slice(0, 12)) {
    lines.push(
      `| ${s.label} | ${s.flat250.n} | ${pct(s.flat250.hitRate)} | ${pct(s.flat250.roi)} | ${s.flat250.calmar?.toFixed(2) ?? "-"} |`
    );
  }
  lines.push("");
  lines.push("## Families and leagues (OVR≥70 Rel≥60 flat €2.50)");
  lines.push("");
  lines.push("| Slice | n | Hit | ROI |");
  lines.push("|---|---:|---:|---:|");
  for (const [k, v] of Object.entries(n.byFamily ?? {})) {
    lines.push(`| family ${k} | ${v.n} | ${pct(v.hitRate)} | ${pct(v.roi)} |`);
  }
  for (const [k, v] of Object.entries(n.byLeague ?? {})) {
    lines.push(`| league ${k} | ${v.n} | ${pct(v.hitRate)} | ${pct(v.roi)} |`);
  }
  lines.push("");
  lines.push("## Live ledger from 1 Dec 2026");
  lines.push("");
  if (ledger) {
    const L = ledger as {
      n: number;
      wins: number;
      losses: number;
      hitRate: number | null;
      roi: number | null;
      pnl: number;
      staked: number;
      avgOdds: number | null;
      stackedMatches: number;
      advice: string[];
    };
    lines.push(`Settled **${L.n}** bets (${L.wins}W / ${L.losses}L), hit ${pct(L.hitRate)}, ROI ${pct(L.roi)}, P&L ${money(L.pnl)} on €${L.staked.toFixed(2)} staked. Avg odds ${L.avgOdds?.toFixed(2) ?? "-"}. Stacked same-match tickets: ${L.stackedMatches}.`);
    lines.push("");
    for (const a of L.advice ?? []) lines.push(`- ${a}`);
  }
  lines.push("");
  lines.push("## Honest limits");
  lines.push("");
  lines.push("- Full 7-engine × 7-league weekly retrains did not finish (Supabase 521 / runtime). Ratings still leak later-week xG into earlier kickoffs except where expanding overlays wrote dated `as_of` snapshots.");
  lines.push("- OddsPortal EH/AH keys were inverted or over-edged; those prices are dropped. Season P&L is therefore a cleaned subset, not every board line.");
  lines.push("- In-sample top cells (Rel≥75, n≈20) are diagnostics. Only nested locked and the 1 Dec ledger can be used for advice.");
  lines.push("");
  lines.push("## Calibration follow-up");
  lines.push("");
  if (iso) {
    const I = iso as {
      n: number;
      deployRecommended: boolean;
      rawHoldoutBrier: number;
      calibratedHoldoutBrier: number;
      note: string;
    };
    lines.push(`Rows ${I.n}. Raw holdout Brier ${I.rawHoldoutBrier?.toFixed(4)} vs isotonic ${I.calibratedHoldoutBrier?.toFixed(4)}. Deploy: **${I.deployRecommended ? "yes" : "no"}**.`);
    lines.push("");
    lines.push(I.note);
  }
  lines.push("");
  lines.push("## Go-forward policy");
  lines.push("");
  const nestedRoi = nestedBlock?.roi ?? null;
  const nestedHit = nestedBlock?.hitRate ?? null;
  const nestedLooksTooGood = nestedRoi != null && nestedRoi > 0.4;
  if (nestedLooksTooGood) {
    lines.push("- Nested ROI is still too high to treat as a bankroll-sizing result. OddsPortal handicap mapping remains noisy even after dropping inverted prices. Do not raise stakes off this grid.");
    lines.push("- Live book from 1 Dec (Toto-like, €2.50) is the honest sample: keep Rel≥60, prefer Rel≥70, cap 2 lines per match, min odds 1.40 when the price is a heavy favorite cover.");
    lines.push("- Do not ship OVR≥70 without Reliability. Do not retune value-action.ts yet.");
    lines.push("- Keep expanding-window overlays in production so A/D/FR never include future xG.");
  } else if (nestedRoi != null && nestedRoi > 0 && (nestedHit ?? 0) >= 0.55) {
    lines.push("- Nested locked is positive, but the weekly picker often drifted to Rel≥50 and lost the latest week. Do not copy the picker blindly.");
    lines.push("- Live default: OVR≥70 + Rel≥60, cap 2 lines per match, €2.50 flats. Prefer Rel≥70 when you can live with fewer tickets.");
    lines.push("- Do not bet OVR≥70 without Reliability. Do not raise Kelly or €10/€25 until Toto coverage is longer.");
    lines.push("- Keep expanding-window overlays in production so A/D/FR never include future xG.");
  } else {
    lines.push("- Nested locked ROI did not clear a confident bar. Keep €2.50 flats, Rel≥70 when volume allows, and do not raise stakes.");
    lines.push("- Re-run after more OddsPortal/Toto weeks. Do not retune value-action.ts yet.");
  }
  lines.push("- Wire as-of Reliability on `/value` when the expanding-day layer is stored per day.");
  lines.push("- Only ship the isotonic pUsed map if this report's calibrator deploy flag is yes.");
  lines.push("");

  const md = lines.join("\n");
  const reports = path.join(process.cwd(), "data/reports");
  fs.mkdirSync(reports, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  const file = path.join(reports, `glpm-weekly-wf-${stamp}.md`);
  fs.writeFileSync(file, md);
  fs.writeFileSync(path.join(dir, "glpm-weekly-wf-latest.md"), md);
  console.log(`Wrote ${file}`);
}

main();
