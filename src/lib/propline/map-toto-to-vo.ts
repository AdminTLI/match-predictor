/**
 * Map PropLine book markets onto Value Opportunities row ids.
 * Toto supplies core markets; Pinnacle supplies AH / EH when Toto is thin.
 */

import {
  PROPLINE_AH_LINES,
  PROPLINE_BOOK_PINNACLE,
  PROPLINE_BOOK_TOTO,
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

function findBook(
  event: PropLineEvent,
  key: string
): PropLineBookmaker | null {
  const books = event.bookmakers ?? [];
  const exact = books.find((b) => b.key === key);
  if (exact) return exact;
  const re = new RegExp(key, "i");
  return books.find((b) => re.test(b.key) || re.test(b.title)) ?? null;
}

function totoBook(event: PropLineEvent): PropLineBookmaker | null {
  return findBook(event, PROPLINE_BOOK_TOTO);
}

function pinnacleBook(event: PropLineEvent): PropLineBookmaker | null {
  return findBook(event, PROPLINE_BOOK_PINNACLE);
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

function isHomeOutcome(
  o: PropLineOutcome,
  home: string
): boolean {
  if (o.side === "home") return true;
  const n = norm(o.name);
  return n === norm(home) || n === "home" || n === "1";
}

function isAwayOutcome(
  o: PropLineOutcome,
  away: string
): boolean {
  if (o.side === "away") return true;
  const n = norm(o.name);
  return n === norm(away) || n === "away" || n === "2";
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
      if (isHomeOutcome(o, home)) {
        push(out, seen, "1x2-home", o, o.name);
      } else if (isAwayOutcome(o, away)) {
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
  const h = norm(home);
  const a = norm(away);
  for (const market of markets) {
    for (const o of market.outcomes ?? []) {
      const n = norm(o.name);
      const hasHome = n.includes(h);
      const hasAway = n.includes(a);
      const hasDraw = n.includes("draw");
      // Toto: "Home/Draw", "Away/Draw", "Home/Away"
      // Pinnacle: "Draw Or Home", "Draw Or Away", "Home Or Away"
      if (
        n === "1x" ||
        n === "home/draw" ||
        n === "draw/home" ||
        (hasHome && hasDraw && !hasAway)
      ) {
        push(out, seen, "dc-1x", o, o.name);
      } else if (
        n === "12" ||
        n === "home/away" ||
        n === "away/home" ||
        (hasHome && hasAway && !hasDraw)
      ) {
        push(out, seen, "dc-12", o, o.name);
      } else if (
        n === "x2" ||
        n === "draw/away" ||
        n === "away/draw" ||
        (hasAway && hasDraw && !hasHome)
      ) {
        push(out, seen, "dc-x2", o, o.name);
      }
    }
  }
}

/**
 * PropLine sometimes labels non-match (or corrupt) totals as point 0.5 with
 * near-even American prices. Real match Over 0.5 is almost always <= ~1.20.
 */
function isPlausibleMatchTotalPrice(
  line: number,
  side: "over" | "under",
  price: number
): boolean {
  if (!(price > 1.01) || price >= 50) return false;
  if (line === 0.5) {
    if (side === "over") return price <= 1.25;
    return price >= 5;
  }
  return true;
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
        const price = outcomeDecimalPrice(o);
        if (price == null) continue;
        if (n === "over") {
          if (!isPlausibleMatchTotalPrice(line, "over", price)) continue;
          push(out, seen, `ou-over-${line}`, o, o.name);
        }
        if (n === "under") {
          if (!isPlausibleMatchTotalPrice(line, "under", price)) continue;
          push(out, seen, `ou-under-${line}`, o, o.name);
        }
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
        if (isHomeOutcome(o, home)) {
          if (pointsClose(o.point, line)) {
            push(out, seen, `ah-home-${line}`, o, o.name);
          }
        } else if (isAwayOutcome(o, away)) {
          if (pointsClose(o.point, -line)) {
            push(out, seen, `ah-away-${line}`, o, o.name);
          }
        }
      }
    }
  }
}

/**
 * European handicap: all three outcomes share the home line as `point`.
 * VO rows use integer home lines -3..-1 and 1..3.
 */
function mapEuropeanHandicap(
  markets: PropLineMarket[],
  home: string,
  away: string,
  out: TotoSelectedOdds[],
  seen: Set<string>
) {
  for (const market of markets) {
    for (const o of market.outcomes ?? []) {
      const point = o.point;
      if (point == null || !Number.isFinite(point)) continue;
      if (!Number.isInteger(point) || point === 0) continue;
      if (Math.abs(point) > 3) continue;
      const tag = String(point);
      if (isHomeOutcome(o, home)) {
        push(out, seen, `eh-${tag}-h`, o, o.name);
      } else if (o.side === "draw" || isDrawName(o.name)) {
        push(out, seen, `eh-${tag}-d`, o, o.name);
      } else if (isAwayOutcome(o, away)) {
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
  mapEuropeanHandicap(
    marketsByKey(book, "european_handicap"),
    home,
    away,
    out,
    seen
  );
  mapShotsOu(marketsByKey(book, "total_shots"), "shots", out, seen);
  mapShotsOu(marketsByKey(book, "total_shots_on_target"), "sot", out, seen);

  return out;
}

/**
 * Pinnacle gap-fill: AH / EH (+ double chance when Toto is thin).
 * Do not fill match totals from Pinnacle here - PropLine often returns corrupt
 * 0.5 lines (~even money) that are not Toto's match Over/Under prices.
 */
export function mapPropLineEventToPinnacleHandicapRows(
  event: PropLineEvent
): TotoSelectedOdds[] {
  const book = pinnacleBook(event);
  if (!book) return [];

  const home = event.home_team;
  const away = event.away_team;
  const out: TotoSelectedOdds[] = [];
  const seen = new Set<string>();

  mapSpreads(marketsByKey(book, "spreads"), home, away, out, seen);
  mapEuropeanHandicap(
    marketsByKey(book, "european_handicap"),
    home,
    away,
    out,
    seen
  );
  mapDoubleChance(marketsByKey(book, "double_chance"), home, away, out, seen);

  return out;
}

/**
 * Full Pinnacle board map for Toto-empty leagues (e.g. Eerste Divisie).
 * Uses the same plausible-total filter so corrupt ~even 0.5 O/U is dropped.
 */
export function mapPropLineEventToPinnacleCoreRows(
  event: PropLineEvent
): TotoSelectedOdds[] {
  const book = pinnacleBook(event);
  if (!book) return [];

  const home = event.home_team;
  const away = event.away_team;
  const out: TotoSelectedOdds[] = [];
  const seen = new Set<string>();

  mapH2h(marketsByKey(book, "h2h"), home, away, out, seen);
  mapBtts(marketsByKey(book, "both_teams_to_score"), out, seen);
  mapDoubleChance(marketsByKey(book, "double_chance"), home, away, out, seen);
  mapTotals(marketsByKey(book, "totals"), out, seen);
  mapSpreads(marketsByKey(book, "spreads"), home, away, out, seen);
  mapEuropeanHandicap(
    marketsByKey(book, "european_handicap"),
    home,
    away,
    out,
    seen
  );

  return out;
}

/** Prefer handicap-only Pinnacle fill when Toto exists; else full core map. */
export function mapPropLineEventToPinnacleBoardRows(
  event: PropLineEvent,
  totoRowCount: number
): TotoSelectedOdds[] {
  if (totoRowCount > 0) return mapPropLineEventToPinnacleHandicapRows(event);
  return mapPropLineEventToPinnacleCoreRows(event);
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

/**
 * Row ids Pinnacle may supply as gap-fill when Toto also priced the event.
 * Toto stays preferred for overlapping selections.
 * Match O/U stays Toto-only in that case (no Pinnacle totals fill).
 */
export function isHandicapBoardRowId(rowId: string): boolean {
  return (
    rowId.startsWith("ah-") ||
    rowId.startsWith("eh-") ||
    rowId.startsWith("dc-")
  );
}

/** Whether a stored Pinnacle selection may appear on the board beside Toto. */
export function isPinnacleBoardFillRowId(
  rowId: string,
  totoSelectionCount: number
): boolean {
  if (totoSelectionCount <= 0) return true;
  return isHandicapBoardRowId(rowId);
}
