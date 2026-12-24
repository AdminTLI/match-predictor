import type { ConfidenceTier } from "@/lib/value-opportunities/confidence-layer";
import type { ValueAction } from "@/lib/value-opportunities/value-action";

export type ValueSignalPreset =
  | "positive_model_edge"
  | "positive_hist_edge"
  | "has_history"
  | "kelly_positive";

export type HistEdgePreset = "any" | "gt0" | "gte3" | "gte5" | "gte8";

export type ValueOpportunityFiltersState = {
  /** Empty = all tiers. OR within selection. */
  tiers: ConfidenceTier[];
  /** Empty = all actions. OR within selection. */
  actions: ValueAction[];
  histEdge: HistEdgePreset;
  modelOddsMin: string;
  modelOddsMax: string;
  fairOddsMin: string;
  fairOddsMax: string;
  marketOddsMin: string;
  marketOddsMax: string;
  /** Model probability as percent (0-100). */
  modelProbMin: string;
  modelProbMax: string;
  /** Market implied probability as percent (0-100). */
  marketProbMin: string;
  marketProbMax: string;
  /** Model edge % min/max. */
  modelEdgeMin: string;
  modelEdgeMax: string;
  /** Spreadsheet OVR score 0-100. */
  ovrMin: string;
  ovrMax: string;
  /** History-backed Reliability score 0-100. */
  reliabilityMin: string;
  reliabilityMax: string;
  /**
   * Bankroll in euros for Kelly stake display (sizing only - does not filter rows).
   * Stored as string so the input can be edited freely.
   */
  bankroll: string;
  requireBookOdds: boolean;
  /** Hide rows already committed to the portfolio (open/settled/void). */
  hideInPortfolio: boolean;
  /** Empty = no signal constraint. OR within selection (row must match at least one). */
  signals: ValueSignalPreset[];
};

export const DEFAULT_VALUE_FILTERS: ValueOpportunityFiltersState = {
  tiers: [],
  actions: [],
  histEdge: "any",
  modelOddsMin: "",
  modelOddsMax: "",
  fairOddsMin: "",
  fairOddsMax: "",
  marketOddsMin: "",
  marketOddsMax: "",
  modelProbMin: "",
  modelProbMax: "",
  marketProbMin: "",
  marketProbMax: "",
  modelEdgeMin: "",
  modelEdgeMax: "",
  ovrMin: "",
  ovrMax: "",
  reliabilityMin: "",
  reliabilityMax: "",
  bankroll: "100",
  requireBookOdds: false,
  hideInPortfolio: false,
  signals: [],
};

export type FilterableValueRow = {
  modelProb: number;
  fairOdds: number | null;
  bookOdds: number | null;
  modelEdgePct: number | null;
  histEdgePct: number | null;
  ovrScore?: number | null;
  reliabilityScore?: number | null;
  confidence?: { tier: ConfidenceTier; n: number } | null;
  kelly?: { fraction: number } | null;
  action?: { action: ValueAction } | null;
};

/** Accept Dutch/EU commas and US dots in numeric filter fields. */
export function parseLocaleNumber(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (!t || t === "-" || t === "." || t === "-.") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * Keep in-progress decimal typing usable on phones that only offer a comma.
 * Allows one separator and an optional leading minus.
 */
export function sanitizeDecimalInput(
  raw: string,
  opts?: { allowNegative?: boolean }
): string {
  const allowNegative = Boolean(opts?.allowNegative);
  let rest = raw.replace(/\s/g, "");
  let negative = false;
  if (allowNegative && rest.startsWith("-")) {
    negative = true;
    rest = rest.slice(1);
  }
  let out = "";
  let seenSep = false;
  for (const ch of rest) {
    if (ch >= "0" && ch <= "9") {
      out += ch;
      continue;
    }
    if ((ch === "." || ch === ",") && !seenSep) {
      out += ch;
      seenSep = true;
    }
  }
  return `${negative ? "-" : ""}${out}`;
}

function parseBound(raw: string): number | null {
  return parseLocaleNumber(raw);
}

function inRange(
  value: number | null,
  minRaw: string,
  maxRaw: string
): boolean {
  const min = parseBound(minRaw);
  const max = parseBound(maxRaw);
  if (min == null && max == null) return true;
  if (value == null || !Number.isFinite(value)) return false;
  if (min != null && value < min) return false;
  if (max != null && value > max) return false;
  return true;
}

function matchesHistEdge(
  histEdgePct: number | null,
  preset: HistEdgePreset
): boolean {
  if (preset === "any") return true;
  if (histEdgePct == null || !Number.isFinite(histEdgePct)) return false;
  if (preset === "gt0") return histEdgePct > 0;
  if (preset === "gte3") return histEdgePct >= 3;
  if (preset === "gte5") return histEdgePct >= 5;
  return histEdgePct >= 8;
}

function matchesSignal(
  row: FilterableValueRow,
  signal: ValueSignalPreset
): boolean {
  if (signal === "positive_model_edge") {
    return row.modelEdgePct != null && row.modelEdgePct > 0;
  }
  if (signal === "positive_hist_edge") {
    return row.histEdgePct != null && row.histEdgePct > 0;
  }
  if (signal === "has_history") {
    return (row.confidence?.n ?? 0) > 0;
  }
  return (row.kelly?.fraction ?? 0) > 0;
}

export function modelOddsFromProb(modelProb: number): number | null {
  if (!Number.isFinite(modelProb) || modelProb <= 0) return null;
  return 1 / modelProb;
}

/** Parse filter bankroll; invalid / empty falls back to 100. */
export function parseBankrollEuros(raw: string | undefined, fallback = 100): number {
  const n = parseLocaleNumber(String(raw ?? ""));
  return n != null && n > 0 ? n : fallback;
}

/** AND across dimensions; OR within multi-select tiers/signals. */
export function rowMatchesFilters(
  row: FilterableValueRow,
  filters: ValueOpportunityFiltersState
): boolean {
  if (filters.tiers.length) {
    const tier = row.confidence?.tier ?? "none";
    if (!filters.tiers.includes(tier)) return false;
  }

  if (filters.actions.length) {
    const action = row.action?.action;
    if (!action || !filters.actions.includes(action)) return false;
  }

  if (!matchesHistEdge(row.histEdgePct, filters.histEdge)) return false;

  const modelOdds = modelOddsFromProb(row.modelProb);
  if (!inRange(modelOdds, filters.modelOddsMin, filters.modelOddsMax)) {
    return false;
  }
  if (!inRange(row.fairOdds, filters.fairOddsMin, filters.fairOddsMax)) {
    return false;
  }

  if (filters.requireBookOdds && row.bookOdds == null) return false;
  if (!inRange(row.bookOdds, filters.marketOddsMin, filters.marketOddsMax)) {
    return false;
  }

  const modelProbPct = Number.isFinite(row.modelProb) ? row.modelProb * 100 : null;
  if (!inRange(modelProbPct, filters.modelProbMin, filters.modelProbMax)) {
    return false;
  }
  const marketProbPct =
    row.bookOdds != null && row.bookOdds > 0 ? (1 / row.bookOdds) * 100 : null;
  if (!inRange(marketProbPct, filters.marketProbMin, filters.marketProbMax)) {
    return false;
  }
  if (!inRange(row.modelEdgePct, filters.modelEdgeMin, filters.modelEdgeMax)) {
    return false;
  }
  if (!inRange(row.ovrScore ?? null, filters.ovrMin, filters.ovrMax)) {
    return false;
  }
  if (
    !inRange(
      row.reliabilityScore ?? null,
      filters.reliabilityMin,
      filters.reliabilityMax
    )
  ) {
    return false;
  }

  if (filters.signals.length) {
    const any = filters.signals.some((s) => matchesSignal(row, s));
    if (!any) return false;
  }

  return true;
}

export function valueFiltersActive(filters: ValueOpportunityFiltersState): boolean {
  return (
    filters.tiers.length > 0 ||
    filters.actions.length > 0 ||
    filters.histEdge !== "any" ||
    Boolean(filters.modelOddsMin.trim()) ||
    Boolean(filters.modelOddsMax.trim()) ||
    Boolean(filters.fairOddsMin.trim()) ||
    Boolean(filters.fairOddsMax.trim()) ||
    Boolean(filters.marketOddsMin.trim()) ||
    Boolean(filters.marketOddsMax.trim()) ||
    Boolean(filters.modelProbMin.trim()) ||
    Boolean(filters.modelProbMax.trim()) ||
    Boolean(filters.marketProbMin.trim()) ||
    Boolean(filters.marketProbMax.trim()) ||
    Boolean(filters.modelEdgeMin.trim()) ||
    Boolean(filters.modelEdgeMax.trim()) ||
    Boolean(filters.ovrMin.trim()) ||
    Boolean(filters.ovrMax.trim()) ||
    Boolean(filters.reliabilityMin.trim()) ||
    Boolean(filters.reliabilityMax.trim()) ||
    filters.requireBookOdds ||
    filters.hideInPortfolio ||
    filters.signals.length > 0
  );
}

export function valueFiltersEmptyMessage(
  filters: ValueOpportunityFiltersState
): string {
  if (!valueFiltersActive(filters)) return "No markets to show.";
  return "No rows match these filters - clear one or more.";
}
