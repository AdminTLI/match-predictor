import { settledAtInWindow } from "@/lib/benchmark/windows";
import { GLPM_LEAGUE_META } from "@/lib/glpm/live-scores/league-meta";
import { NL_BOOKMAKER_PRESETS } from "@/lib/portfolio/bookmakers";
import type { PortfolioPositionRow } from "@/lib/portfolio/db";

export type PortfolioSummaryWindowOpts = {
  settledFromIso: string;
  settledToIso: string;
};

/** Keep opens/void/archived; keep settled only when settled_at is in the window. */
export function filterPortfolioRowsForSettledWindow(
  rows: PortfolioPositionRow[],
  opts: PortfolioSummaryWindowOpts
): PortfolioPositionRow[] {
  return rows.filter((r) => {
    if (r.status !== "settled") return true;
    return settledAtInWindow(
      r.settled_at,
      opts.settledFromIso,
      opts.settledToIso
    );
  });
}

export type PortfolioBucketStat = {
  key: string;
  label: string;
  count: number;
  stake: number;
  pnl: number;
  hits: number;
  settled: number;
  hitRate: number | null;
};

function leagueLabel(leagueSmId: number | null): string {
  if (leagueSmId == null) return "Unknown league";
  return GLPM_LEAGUE_META[leagueSmId]?.name ?? `League ${leagueSmId}`;
}

function bookmakerLabel(key: string): string {
  const preset = NL_BOOKMAKER_PRESETS.find((b) => b.key === key)?.label;
  if (preset) return preset;
  if (!key || key === "unknown") return "Unknown";
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function bump(
  map: Map<string, PortfolioBucketStat>,
  key: string,
  label: string,
  row: PortfolioPositionRow
) {
  let b = map.get(key);
  if (!b) {
    b = {
      key,
      label,
      count: 0,
      stake: 0,
      pnl: 0,
      hits: 0,
      settled: 0,
      hitRate: null,
    };
    map.set(key, b);
  }
  b.count += 1;
  b.stake += Number(row.stake) || 0;
  if (row.status === "settled" && row.pnl != null) {
    b.pnl += Number(row.pnl) || 0;
    b.settled += 1;
    if (row.hit) b.hits += 1;
  }
  b.hitRate = b.settled > 0 ? b.hits / b.settled : null;
}

export function buildPortfolioSummary(rows: PortfolioPositionRow[]) {
  const open = rows.filter((r) => r.status === "open");
  const settled = rows.filter((r) => r.status === "settled");
  const archived = rows.filter((r) => r.status === "archived");

  const openStake = open.reduce((s, r) => s + (Number(r.stake) || 0), 0);
  const settledStake = settled.reduce((s, r) => s + (Number(r.stake) || 0), 0);
  const settledPnl = settled.reduce((s, r) => s + (Number(r.pnl) || 0), 0);
  const hits = settled.filter((r) => r.hit).length;

  const byLeague = new Map<string, PortfolioBucketStat>();
  const byFamily = new Map<string, PortfolioBucketStat>();
  const byBook = new Map<string, PortfolioBucketStat>();

  for (const row of rows) {
    if (row.status === "archived") continue;
    const leagueKey =
      row.league_sm_id != null ? String(row.league_sm_id) : "unknown";
    bump(byLeague, leagueKey, leagueLabel(row.league_sm_id), row);
    const family = row.family?.trim() || "Other";
    bump(byFamily, family, family, row);
    const book = row.bookmaker_key || "unknown";
    bump(byBook, book, bookmakerLabel(book), row);
  }

  const roi = settledStake > 0 ? settledPnl / settledStake : null;

  return {
    counts: {
      open: open.length,
      settled: settled.length,
      archived: archived.length,
      total: rows.filter((r) => r.status !== "archived").length,
    },
    openStake,
    settledStake,
    settledPnl,
    hitRate: settled.length ? hits / settled.length : null,
    roi,
    byLeague: [...byLeague.values()].sort((a, b) => b.count - a.count),
    byFamily: [...byFamily.values()].sort((a, b) => b.count - a.count),
    byBookmaker: [...byBook.values()].sort((a, b) => b.count - a.count),
  };
}
