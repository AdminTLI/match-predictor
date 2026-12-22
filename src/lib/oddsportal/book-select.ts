/**
 * Pick one decimal price per selection for backtests from OddsPortal book grids.
 *
 * Strategy (accuracy / reliability):
 * - Prefer established European retail books over crypto/offshore listings.
 * - When several trusted books quote a line, use the **median** (not the mean):
 *   one outlier soft book does not pull the consensus the way an average would.
 * - When two or more trusted Europeans quote, median beats mean (one soft outlier).
 */

/** Guest bonus banner ids (mostly crypto / offshore). Excluded from consensus. */
export const ODDSPORTAL_CRYPTO_OR_OFFSHORE_IDS = new Set([
  43, 417, 500, 550, 573, 575, 899, 909, 997, 1011, 1193, 1269,
]);

export const ODDSPORTAL_BET365_ID = "16";

export type ProviderNameMap = Record<string, string>;

const EUROPEAN_NAME =
  /toto|unibet|bet365|pinnacle|bwin|william hill|ladbrokes|coral|betfair|bet-at-home|betway|marathon|betsson|nordic|interwetten|sportingbet|888sport|sky bet|betclic|winamax|pmu|zebet|-tipico|parionssport|france pari/i;

const CRYPTO_NAME =
  /stake|cloudbet|ggbet|1xbet|22bet|melbet|megapari|rainbet|bet105|crypto|roobet|bc\.game|sportsbet\.io|bets\.io/i;

export function isExcludedBook(
  providerId: string,
  providerNames: ProviderNameMap
): boolean {
  if (ODDSPORTAL_CRYPTO_OR_OFFSHORE_IDS.has(Number(providerId))) return true;
  const name = providerNames[providerId] ?? "";
  return CRYPTO_NAME.test(name);
}

export function isPreferredEuropeanBook(
  providerId: string,
  providerNames: ProviderNameMap
): boolean {
  if (isExcludedBook(providerId, providerNames)) return false;
  if (providerId === ODDSPORTAL_BET365_ID) return true;
  const name = providerNames[providerId] ?? "";
  if (EUROPEAN_NAME.test(name)) return true;
  // Classic books often appear only by numeric id (not in guest provider list).
  return !ODDSPORTAL_CRYPTO_OR_OFFSHORE_IDS.has(Number(providerId));
}

function median(nums: number[]): number | null {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export type BookPickMeta = {
  price: number;
  book: string;
  method: "bet365" | "eu_median" | "single_trusted" | "all_median";
  nBooks: number;
};

/**
 * @param pricesByProviderId outcome index -> providerId -> decimal
 */
export function pickConsensusDecimal(
  pricesByProviderId: Record<string, number>,
  providerNames: ProviderNameMap
): BookPickMeta | null {
  const entries = Object.entries(pricesByProviderId).filter(
    ([, p]) => Number.isFinite(p) && p > 1 && p < 1000
  );
  if (!entries.length) return null;

  const trusted = entries.filter(([id]) =>
    isPreferredEuropeanBook(id, providerNames)
  );
  const pool = trusted.length ? trusted : entries;
  const prices = pool.map(([, p]) => p);
  const med = median(prices);
  if (med == null) return null;

  const soleBet365 =
    trusted.length === 1 && trusted[0]![0] === ODDSPORTAL_BET365_ID;

  const method =
    soleBet365
      ? "bet365"
      : trusted.length >= 2
        ? "eu_median"
        : trusted.length === 1
          ? "single_trusted"
          : "all_median";

  const bookLabel =
    method === "bet365"
      ? "bet365"
      : method === "eu_median"
        ? "oddsportal_eu_median"
        : method === "single_trusted"
          ? providerNames[pool[0]![0]]?.toLowerCase().replace(/\s+/g, "_") ||
            `op_${pool[0]![0]}`
          : "oddsportal_median";

  return {
    price: Math.round(med * 100) / 100,
    book: bookLabel,
    method,
    nBooks: pool.length,
  };
}