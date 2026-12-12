/**
 * Filter-aware Move for the Value Board.
 *
 * Move = current book odds − odds at the earliest snapshot where the row
 * would have passed the filters currently applied on the page.
 */

import type { ConfidenceLookup } from "@/lib/value-opportunities/confidence-layer";
import { valueRowIdToMarketKey } from "@/lib/value-opportunities/confidence-layer";
import {
  parseBankrollEuros,
  rowMatchesFilters,
  type FilterableValueRow,
  type ValueOpportunityFiltersState,
} from "@/lib/value-opportunities/row-filters";
import { suggestKellyStake } from "@/lib/value-opportunities/kelly-stake";
import { computeOvrSafety } from "@/lib/value-opportunities/ovr-safety";
import { suggestValueAction } from "@/lib/value-opportunities/value-action";

export type OddsHistoryPoint = {
  decimalOdds: number;
  capturedAt: string;
};

export type OddsMoveRowInput = {
  rowId: string;
  leagueSmId: number;
  modelProb: number;
  fairOdds: number | null;
  reliabilityScore: number;
  confidence: ConfidenceLookup | null;
  bookOdds: number | null;
  oddsHistory?: OddsHistoryPoint[];
};

/** Project a board row onto a historical book price for filter matching. */
export function projectValueRowAtOdds(
  row: OddsMoveRowInput,
  bookOdds: number,
  bankroll: number
): FilterableValueRow {
  const { ovrScore } = computeOvrSafety({
    modelProb: row.modelProb,
    bookOdds,
  });
  const modelEdgePct =
    Number.isFinite(row.modelProb) && bookOdds > 1
      ? (row.modelProb * bookOdds - 1) * 100
      : null;

  const confidence = row.confidence;
  const kelly = confidence
    ? suggestKellyStake({
        modelProb: row.modelProb,
        decimalOdds: bookOdds,
        confidence,
        bankroll,
      })
    : null;
  const histEdgePct =
    kelly != null ? (kelly.pUsed * bookOdds - 1) * 100 : null;
  const marketKey = valueRowIdToMarketKey(row.rowId);
  const action = suggestValueAction({
    bookOdds,
    confidence: confidence ?? undefined,
    kelly: kelly ?? undefined,
    modelEdgePct,
    histEdgePct,
    marketKey,
    leagueSmId: row.leagueSmId,
  });

  return {
    modelProb: row.modelProb,
    fairOdds: row.fairOdds,
    bookOdds,
    modelEdgePct,
    histEdgePct,
    ovrScore,
    reliabilityScore: row.reliabilityScore,
    confidence: confidence
      ? { tier: confidence.tier, n: confidence.n }
      : null,
    kelly: kelly ? { fraction: kelly.fraction } : null,
    action: { action: action.action },
  };
}

/**
 * Earliest historical price that would pass `filters` (portfolio hide ignored).
 * History must be ascending by capturedAt.
 */
export function findFirstQualifyingOdds(input: {
  row: OddsMoveRowInput;
  history: OddsHistoryPoint[];
  filters: ValueOpportunityFiltersState;
  bankroll?: number;
}): number | null {
  const bankroll = parseBankrollEuros(
    input.filters.bankroll,
    input.bankroll ?? 100
  );
  // Portfolio membership is not historical - evaluate Move without it.
  const filtersForHistory: ValueOpportunityFiltersState = {
    ...input.filters,
    hideInPortfolio: false,
  };

  const points =
    input.history.length > 0
      ? input.history
      : input.row.bookOdds != null && input.row.bookOdds > 1
        ? [
            {
              decimalOdds: input.row.bookOdds,
              capturedAt: "",
            },
          ]
        : [];

  for (const point of points) {
    if (!Number.isFinite(point.decimalOdds) || point.decimalOdds <= 1) continue;
    const projected = projectValueRowAtOdds(
      input.row,
      point.decimalOdds,
      bankroll
    );
    if (rowMatchesFilters(projected, filtersForHistory)) {
      return point.decimalOdds;
    }
  }
  return null;
}

/**
 * Decimal Move since first filter-qualifying snapshot.
 * Positive = longer / better for the bettor vs first qualify.
 */
export function computeFilterAwareOddsDelta(input: {
  row: OddsMoveRowInput;
  filters: ValueOpportunityFiltersState;
  bankroll?: number;
}): number | null {
  const current = input.row.bookOdds;
  if (current == null || !Number.isFinite(current) || current <= 1) return null;

  const first = findFirstQualifyingOdds({
    row: input.row,
    history: input.row.oddsHistory ?? [],
    filters: input.filters,
    bankroll: input.bankroll,
  });
  if (first == null) return null;
  return current - first;
}
