import {
  pickConsensusDecimal,
  type ProviderNameMap,
} from "@/lib/oddsportal/book-select";
import {
  normalizeOddsMap,
  parseHandicapFromUkey,
  type DatBackEntry,
} from "@/lib/oddsportal/client";
import { PROPLINE_OU_LINES, PROPLINE_AH_LINES } from "@/lib/propline/config";

export type ParsedOddsLine = {
  rowId: string;
  price: number;
  book: string;
};

function formatOuLine(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function formatAhLine(n: number): string {
  if (Object.is(n, -0) || n === 0) return "0";
  return String(n);
}

function formatEhTag(line: number): string {
  if (line < 0) return String(line);
  return String(line);
}

function collectPricesPerOutcome(
  entry: DatBackEntry,
  outcomeKey: string
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [providerId, grid] of Object.entries(entry.odds)) {
    const map = normalizeOddsMap(grid);
    const price = map[outcomeKey];
    if (price != null && price > 1) out[providerId] = price;
  }
  return out;
}

function pushPick(
  sink: Map<string, ParsedOddsLine>,
  rowId: string,
  pricesByProvider: Record<string, number>,
  providerNames: ProviderNameMap
) {
  const pick = pickConsensusDecimal(pricesByProvider, providerNames);
  if (!pick) return;
  sink.set(rowId, { rowId, price: pick.price, book: pick.book });
}

export function parseDatToRowLines(
  back: Record<string, DatBackEntry>,
  bettingTypeId: number,
  providerNames: ProviderNameMap
): ParsedOddsLine[] {
  const byRow = new Map<string, ParsedOddsLine>();

  for (const [ukey, entry] of Object.entries(back)) {
    const hcap =
      entry.handicap != null
        ? Number(entry.handicap)
        : parseHandicapFromUkey(ukey);
    const hLine = Number.isFinite(hcap) ? hcap! : null;

    switch (bettingTypeId) {
      case 1: {
        pushPick(byRow, "1x2-home", collectPricesPerOutcome(entry, "0"), providerNames);
        pushPick(byRow, "1x2-draw", collectPricesPerOutcome(entry, "1"), providerNames);
        pushPick(byRow, "1x2-away", collectPricesPerOutcome(entry, "2"), providerNames);
        break;
      }
      case 6: {
        pushPick(byRow, "dnb-home", collectPricesPerOutcome(entry, "0"), providerNames);
        pushPick(byRow, "dnb-away", collectPricesPerOutcome(entry, "1"), providerNames);
        break;
      }
      case 4: {
        pushPick(byRow, "dc-1x", collectPricesPerOutcome(entry, "0"), providerNames);
        pushPick(byRow, "dc-12", collectPricesPerOutcome(entry, "1"), providerNames);
        pushPick(byRow, "dc-x2", collectPricesPerOutcome(entry, "2"), providerNames);
        break;
      }
      case 13: {
        pushPick(byRow, "btts-yes", collectPricesPerOutcome(entry, "0"), providerNames);
        pushPick(byRow, "btts-no", collectPricesPerOutcome(entry, "1"), providerNames);
        break;
      }
      case 2: {
        if (hLine == null) break;
        const lineKey = formatOuLine(hLine);
        if (!(PROPLINE_OU_LINES as readonly number[]).includes(hLine)) break;
        pushPick(
          byRow,
          `ou-over-${lineKey}`,
          collectPricesPerOutcome(entry, "0"),
          providerNames
        );
        pushPick(
          byRow,
          `ou-under-${lineKey}`,
          collectPricesPerOutcome(entry, "1"),
          providerNames
        );
        break;
      }
      case 5: {
        if (hLine == null) break;
        if (!(PROPLINE_AH_LINES as readonly number[]).includes(hLine)) break;
        // Board ids are home-perspective for both sides (ah-away--0.5, not ah-away-0.5).
        const tag = formatAhLine(hLine);
        pushPick(
          byRow,
          `ah-home-${tag}`,
          collectPricesPerOutcome(entry, "0"),
          providerNames
        );
        pushPick(
          byRow,
          `ah-away-${tag}`,
          collectPricesPerOutcome(entry, "1"),
          providerNames
        );
        break;
      }
      case 12: {
        if (hLine == null || !Number.isInteger(hLine) || hLine === 0) break;
        if (Math.abs(hLine) > 3) break;
        const tag = formatEhTag(hLine);
        pushPick(byRow, `eh-${tag}-h`, collectPricesPerOutcome(entry, "0"), providerNames);
        pushPick(byRow, `eh-${tag}-d`, collectPricesPerOutcome(entry, "1"), providerNames);
        pushPick(byRow, `eh-${tag}-a`, collectPricesPerOutcome(entry, "2"), providerNames);
        break;
      }
      default:
        break;
    }
  }

  return [...byRow.values()];
}