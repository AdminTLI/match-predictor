/**
 * Map PropLine Toto markets onto Value Opportunities row ids.
 * Missing markets simply produce no rows (deep Toto coverage may be thin).
 */

import {
  PROPLINE_AH_LINES,
  PROPLINE_OU_LINES,
  PROPLINE_TT_LINES,
} from "@/lib/propline/config";
import { outcomeDecimalPrice } from "@/lib/propline/american";
import type {
  PropLineBookmaker,
  PropLineEvent,
  PropLineMarket,
  PropLineOutcome,
  TotoSelectedOdds,
} from "@/lib/propline/types";

function pointsClose(a: number | undefined, b: number): boolean {
  if (a == null || !Number.isFinite(a)) return false;
  return Math.abs(a - b) < 1e-6;
}

function totoBook(event: PropLineEvent): PropLineBookmaker | null {
  const books = event.bookmakers ?? [];
  return (
    books.find((b) => b.key === "toto") ??
    books.find((b) => /toto/i.test(b.key) || /toto/i.test(b.title)) ??
    null
  );
}

function marketsByKey(book: PropLineBookmaker, key: string): PropLineMarket[] {
  return (book.markets ?? []).filter((m) => m.key === key);
}

function push(
  out: TotoSelectedOdds[],
  seen: Set<string>,
  rowId: string,
  outcome: PropLineOutcome,
  label: string
) {
  if (seen.has(rowId)) return;
  const price = outcomeDecimalPrice(outcome);
  if (price == null) return;
  seen.add(rowId);
  out.push({ rowId, price, label });
}

function norm(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

function isDrawName(name: string): boolean {
  const n = norm(name);
  return n === "draw" || n === "x" || n === "tie";
}

function mapH2h(
  markets: PropLineMarket[],
  home: string,
  away: string,
  out: TotoSelectedOdds[],
  seen: Set<string>
) {
  for (const market of markets) {
    for (const o of market.outcomes ?? []) {
      if (o.side === "home" || o.name === home) {
        push(out, seen, "1x2-home", o, o.name);
      } else if (o.side === "away" || o.name === away) {
        push(out, seen, "1x2-away", o, o.name);
      } else if (o.side === "draw" || isDrawName(o.name)) {
        push(out, seen, "1x2-draw", o, o.name);
      }
    }
  }
}

function mapBtts(
  markets: PropLineMarket[],
  out: TotoSelectedOdds[],
  seen: Set<string>
) {
  for (const market of markets) {
    for (const o of market.outcomes ?? []) {
      const n = norm(o.name);
      if (n === "yes" || n === "ja") push(out, seen, "btts-yes", o, o.name);
      else if (n === "no" || n === "nee") push(out, seen, "btts-no", o, o.name);
    }
  }
}

function mapDoubleChance(
  markets: PropLineMarket[],
  home: string,
  away: string,
  out: TotoSelectedOdds[],
  seen: Set<string>
) {
  for (const market of markets) {
    for (const o of market.outcomes ?? []) {
      const n = norm(o.name);
      if (
        n === "1x" ||
        n === "home/draw" ||
        n.includes(`${norm(home)}/draw`) ||
        n.includes(`${norm(home)} / draw`)
      ) {
        push(out, seen, "dc-1x", o, o.name);
      } else if (
        n === "12" ||
        n === "home/away" ||
        (n.includes(norm(home)) && n.includes(norm(away)))
      ) {
        push(out, seen, "dc-12", o, o.name);
      } else if (
        n === "x2" ||
        n === "draw/away" ||
        n.includes(`draw/${norm(away)}`) ||
        n.includes(`draw / ${norm(away)}`)
      ) {
        push(out, seen, "dc-x2", o, o.name);
      }
    }
  }
}

function mapTotals(
  markets: PropLineMarket[],
  out: TotoSelectedOdds[],
  seen: Set<string>
) {
  for (const market of markets) {
    // Game totals only (team totals have team set).
    const isTeam = Boolean(market.outcomes?.some((o) => o.team));
    if (isTeam) continue;
    for (const line of PROPLINE_OU_LINES) {
      for (const o of market.outcomes ?? []) {
        if (!pointsClose(o.point, line)) continue;
        const n = norm(o.name);
        if (n === "over") push(out, seen, `ou-over-${line}`, o, o.name);
        if (n === "under") push(out, seen, `ou-under-${line}`, o, o.name);
      }
    }
  }
}

function mapTeamTotals(
  markets: PropLineMarket[],
  home: string,
  away: string,
  out: TotoSelectedOdds[],
  seen: Set<string>
) {
  for (const market of markets) {
    for (const line of PROPLINE_TT_LINES) {
      for (const o of market.outcomes ?? []) {
        if (!pointsClose(o.point, line)) continue;
        const team = (o.team ?? "").trim();
        if (!team) continue;
        const side =
          team === home || norm(team) === norm(home)
            ? "home"
            : team === away || norm(team) === norm(away)
              ? "away"
              : null;
        if (!side) continue;
        const n = norm(o.name);
        if (n === "over") push(out, seen, `tt-${side}-over-${line}`, o, o.name);
        if (n === "under") push(out, seen, `tt-${side}-under-${line}`, o, o.name);
      }
    }
  }
}

function mapSpreads(
  markets: PropLineMarket[],
  home: string,
  away: string,
  out: TotoSelectedOdds[],
  seen: Set<string>
) {
  for (const market of markets) {
    for (const line of PROPLINE_AH_LINES) {
      for (const o of market.outcomes ?? []) {
        if (o.side === "home" || o.name === home) {
          if (pointsClose(o.point, line)) {
            push(out, seen, `ah-home-${line}`, o, o.name);
          }
        } else if (o.side === "away" || o.name === away) {
          if (pointsClose(o.point, -line)) {
            push(out, seen, `ah-away-${line}`, o, o.name);
          }
        }
      }
    }
  }
}

function mapEuropeanHandicap(
  markets: PropLineMarket[],
  out: TotoSelectedOdds[],
  seen: Set<string>
) {
  for (const market of markets) {
    const point = market.outcomes?.[0]?.point;
    if (point == null || !Number.isInteger(point) || point === 0) continue;
    // VO EH rows use integer home lines -3..-1, 1..3.
    if (Math.abs(point) > 3) continue;
    const tag = String(point);
    for (const o of market.outcomes ?? []) {
      if (!pointsClose(o.point, point)) continue;
      if (o.side === "home" || /home/i.test(o.name)) {
        push(out, seen, `eh-${tag}-h`, o, o.name);
      } else if (o.side === "draw" || isDrawName(o.name)) {
        push(out, seen, `eh-${tag}-d`, o, o.name);
      } else if (o.side === "away" || /away/i.test(o.name)) {
        push(out, seen, `eh-${tag}-a`, o, o.name);
      }
    }
  }
}

function mapShotsOu(
  markets: PropLineMarket[],
  prefix: "shots" | "sot",
  out: TotoSelectedOdds[],
  seen: Set<string>
) {
  for (const market of markets) {
    for (const o of market.outcomes ?? []) {
      if (o.point == null || !Number.isFinite(o.point)) continue;
      const line = o.point;
      const n = norm(o.name);
      if (prefix === "shots") {
        if (n === "over") push(out, seen, `shots-over-${line}`, o, o.name);
        if (n === "under") push(out, seen, `shots-under-${line}`, o, o.name);
      } else if (n === "over") {
        push(out, seen, `sot-over-${line}`, o, o.name);
      }
    }
  }
}

/**
 * Extract Toto decimal prices mapped to VO row ids from one PropLine event.
 */
export function mapPropLineEventToTotoVoRows(
  event: PropLineEvent
): TotoSelectedOdds[] {
  const book = totoBook(event);
  if (!book) return [];

  const home = event.home_team;
  const away = event.away_team;
  const out: TotoSelectedOdds[] = [];
  const seen = new Set<string>();

  mapH2h(marketsByKey(book, "h2h"), home, away, out, seen);
  mapBtts(marketsByKey(book, "both_teams_to_score"), out, seen);
  mapDoubleChance(marketsByKey(book, "double_chance"), home, away, out, seen);
  mapTotals(marketsByKey(book, "totals"), out, seen);
  mapTeamTotals(marketsByKey(book, "totals"), home, away, out, seen);
  mapSpreads(marketsByKey(book, "spreads"), home, away, out, seen);
  mapEuropeanHandicap(marketsByKey(book, "european_handicap"), out, seen);
  mapShotsOu(marketsByKey(book, "total_shots"), "shots", out, seen);
  mapShotsOu(marketsByKey(book, "total_shots_on_target"), "sot", out, seen);

  // Team shot markets: treat as match-level only when description lacks team;
  // team_* keys often carry team in description - skip mismatched shapes.
  return out;
}

export function totoRowsToBookMap(
  rows: TotoSelectedOdds[]
): Record<string, string> {
  const bookByRowId: Record<string, string> = {};
  for (const row of rows) {
    bookByRowId[row.rowId] = row.price.toFixed(2);
  }
  return bookByRowId;
}
