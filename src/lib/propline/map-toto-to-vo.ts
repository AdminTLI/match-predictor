/**
 * Map PropLine book markets onto Value Opportunities row ids.
 * Toto supplies core markets; Pinnacle supplies AH / EH when Toto is thin.
 */

import {
  PROPLINE_AH_LINES,
  PROPLINE_BOOK_PINNACLE,
  PROPLINE_BOOK_TOTO,
  PROPLINE_FILL_BOOKS,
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
  const needle = key.toLowerCase();
  return (
    books.find((b) => b.key.toLowerCase() === needle) ??
    books.find((b) => (b.title ?? "").toLowerCase() === needle) ??
    null
  );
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

/** Club tokens used when a book shortens "FC Den Bosch" to "Den Bosch". */
function clubNorm(s: string): string {
  return norm(s)
    .replace(/\b(fc|afc|cf|sc|sv|ac|as|ss|us|calcio|club|de|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function mentionsTeam(outcomeName: string, teamName: string): boolean {
  const outcome = clubNorm(outcomeName);
  const team = clubNorm(teamName);
  if (!outcome || !team) return false;
  if (outcome.includes(team) || team.includes(outcome)) return true;
  const tokens = team.split(" ").filter((t) => t.length >= 4);
  return tokens.some((t) => outcome.includes(t));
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
  for (const market of markets) {
    for (const o of market.outcomes ?? []) {
      const n = norm(o.name);
      const hasHome = mentionsTeam(o.name, home);
      const hasAway = mentionsTeam(o.name, away);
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
 * near-even American prices (~1.90). Real match Over 0.5 stays short.
 */
function isPlausibleMatchTotalPrice(
  line: number,
  side: "over" | "under",
  price: number
): boolean {
  if (!(price > 1.01) || price >= 50) return false;
  if (line === 0.5) {
    // PropLine full-game Over 0.5 can print ~1.25-1.30; reject even-money junk.
    if (side === "over") return price <= 1.35;
    return price >= 3.5;
  }
  return true;
}

function ouPairVig(overPrice: number, underPrice: number): number {
  return 1 / overPrice + 1 / underPrice;
}

function isSaneOuVig(vig: number): boolean {
  return vig >= 1.001 && vig <= 1.2;
}

/**
 * PropLine often returns several totals markets at the same point (full-game,
 * 1H, and junk). First-seen mapping picks inverted Under-favorite 1.5 lines
 * (~2.3 Over) instead of the real match Over (~1.2). Score pairs and keep the
 * best full-game candidate.
 */
function scoreMatchTotalPair(
  line: number,
  overPrice: number,
  underPrice: number
): number | null {
  if (!isPlausibleMatchTotalPrice(line, "over", overPrice)) return null;
  if (!isPlausibleMatchTotalPrice(line, "under", underPrice)) return null;
  if (!isSaneOuVig(ouPairVig(overPrice, underPrice))) return null;
  // Low lines: full-game Over is the favorite. Inverted pairs are alt/junk.
  if (line <= 1.5 && !(overPrice < underPrice)) return null;
  // Prefer the shortest Over among sane pairs (main full-game line).
  return 1 / overPrice;
}

function mapTotals(
  markets: PropLineMarket[],
  out: TotoSelectedOdds[],
  seen: Set<string>
) {
  type OuPair = {
    line: number;
    over: PropLineOutcome;
    under: PropLineOutcome;
    overPrice: number;
    underPrice: number;
    score: number;
  };
  const candidatesByLine = new Map<number, OuPair[]>();

  for (const market of markets) {
    // Game totals only (team totals have team set).
    const isTeam =
      Boolean(market.team) ||
      Boolean(market.outcomes?.some((o) => o.team));
    if (isTeam) continue;

    for (const line of PROPLINE_OU_LINES) {
      let over: PropLineOutcome | null = null;
      let under: PropLineOutcome | null = null;
      for (const o of market.outcomes ?? []) {
        if (!pointsClose(o.point, line)) continue;
        const n = norm(o.name);
        if (n === "over") over = o;
        else if (n === "under") under = o;
      }
      if (!over || !under) continue;

      const overPrice = outcomeDecimalPrice(over);
      const underPrice = outcomeDecimalPrice(under);
      if (overPrice == null || underPrice == null) continue;

      const score = scoreMatchTotalPair(line, overPrice, underPrice);
      if (score == null) continue;

      const list = candidatesByLine.get(line) ?? [];
      list.push({ line, over, under, overPrice, underPrice, score });
      candidatesByLine.set(line, list);
    }
  }

  const bestByLine = new Map<number, OuPair>();
  for (const line of PROPLINE_OU_LINES) {
    const list = (candidatesByLine.get(line) ?? []).sort(
      (a, b) => b.score - a.score
    );
    if (list[0]) bestByLine.set(line, list[0]);
  }

  // Enforce Over-price monotonicity across lines. PropLine often still leaves a
  // "best" 1.5 longer than 2.5 when the true short 1.5 is missing; drop/replace.
  for (let i = 0; i < PROPLINE_OU_LINES.length - 1; i++) {
    const low = PROPLINE_OU_LINES[i]!;
    const high = PROPLINE_OU_LINES[i + 1]!;
    const lowPair = bestByLine.get(low);
    const highPair = bestByLine.get(high);
    if (!lowPair || !highPair) continue;
    if (lowPair.overPrice < highPair.overPrice) continue;

    const replacement = (candidatesByLine.get(low) ?? []).find(
      (p) => p.overPrice < highPair.overPrice
    );
    if (replacement) {
      bestByLine.set(low, replacement);
    } else {
      bestByLine.delete(low);
    }
  }

  for (const line of PROPLINE_OU_LINES) {
    const pair = bestByLine.get(line);
    if (!pair) continue;
    push(out, seen, `ou-over-${line}`, pair.over, pair.over.name);
    push(out, seen, `ou-under-${line}`, pair.under, pair.under.name);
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
        const team = (market.team ?? o.team ?? "").trim();
        if (!team) continue;
        const side =
          team === home || mentionsTeam(team, home)
            ? "home"
            : team === away || mentionsTeam(team, away)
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
 * Extract one book's decimal prices mapped to VO row ids from a PropLine event.
 */
export function mapPropLineBookToVoRows(
  event: PropLineEvent,
  bookKey: string
): TotoSelectedOdds[] {
  const book = findBook(event, bookKey);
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
 * Extract Toto decimal prices mapped to VO row ids from one PropLine event.
 */
export function mapPropLineEventToTotoVoRows(
  event: PropLineEvent
): TotoSelectedOdds[] {
  return mapPropLineBookToVoRows(event, PROPLINE_BOOK_TOTO);
}

export type PropLineBoardPrice = TotoSelectedOdds & { book: string };

/**
 * Merge fill books onto one board: Toto first, then later books only for
 * selections still missing.
 */
export function mergePropLineEventBoardRows(
  event: PropLineEvent
): PropLineBoardPrice[] {
  const out: PropLineBoardPrice[] = [];
  const seen = new Set<string>();
  for (const bookKey of PROPLINE_FILL_BOOKS) {
    for (const row of mapPropLineBookToVoRows(event, bookKey)) {
      if (seen.has(row.rowId)) continue;
      if (!Number.isFinite(row.price) || row.price <= 1) continue;
      seen.add(row.rowId);
      out.push({ ...row, book: bookKey });
    }
  }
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
  return mapPropLineBookToVoRows(event, PROPLINE_BOOK_PINNACLE);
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

/** Whether a stored non-Toto selection may fill a missing board row. */
export function isPinnacleBoardFillRowId(
  rowId: string,
  totoSelectionCount: number
): boolean {
  if (totoSelectionCount <= 0) return true;
  return Boolean(rowId);
}

/** Rows that may be restored from an older warm when a later wave omitted them. */
export function isStickyBoardRowId(rowId: string): boolean {
  return (
    isHandicapBoardRowId(rowId) ||
    rowId.startsWith("tt-") ||
    rowId.startsWith("shots-") ||
    rowId.startsWith("sot-")
  );
}
