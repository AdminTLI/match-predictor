import type { EntitlementFeatures } from "@/lib/billing/types";
import type { ValueBoardPayload, ValueBoardRow } from "@/lib/value-opportunities/board-load";

const DUMMY_MODEL_PROB = 0.52;
const DUMMY_FAIR_ODDS = 1.92;
const DUMMY_BOOK_ODDS = 1.9;
const DUMMY_MARKET_PROB = 0.53;
const DUMMY_EDGE = 4.2;
const DUMMY_HIST_EDGE = 1.1;
const DUMMY_OVR = 61;
const DUMMY_REL = 58;

export function dummyLockedValueBoardRow(row: ValueBoardRow): ValueBoardRow {
  return {
    ...row,
    modelProb: DUMMY_MODEL_PROB,
    fairOdds: DUMMY_FAIR_ODDS,
    bookOdds: DUMMY_BOOK_ODDS,
    marketProb: DUMMY_MARKET_PROB,
    priorBookOdds: null,
    oddsDelta: null,
    oddsHistory: [],
    modelEdgePct: DUMMY_EDGE,
    histEdgePct: DUMMY_HIST_EDGE,
    ovrScore: DUMMY_OVR,
    reliabilityScore: DUMMY_REL,
    confidence: null,
    kelly: null,
    action: null,
    oddsCapturedAt: null,
  };
}

export function redactValueBoardRow(
  row: ValueBoardRow,
  features: Pick<
    EntitlementFeatures,
    "allowValueBoardPartial" | "allowValueBoardFull" | "allowOverallReliability"
  >
): ValueBoardRow {
  if (!features.allowValueBoardPartial && !features.allowValueBoardFull) {
    return dummyLockedValueBoardRow({
      ...row,
      market: "Market",
      family: "Family",
    });
  }
  if (!features.allowValueBoardFull) {
    return dummyLockedValueBoardRow(row);
  }
  if (!features.allowOverallReliability) {
    return {
      ...row,
      ovrScore: DUMMY_OVR,
      reliabilityScore: DUMMY_REL,
    };
  }
  return row;
}

export function redactValueBoardPayload(
  payload: ValueBoardPayload,
  features: Pick<
    EntitlementFeatures,
    "allowValueBoardPartial" | "allowValueBoardFull" | "allowOverallReliability"
  >
): ValueBoardPayload {
  return {
    ...payload,
    rows: payload.rows.map((row) => redactValueBoardRow(row, features)),
  };
}

export function emptyValueBoardPayload(windowHours = 168): ValueBoardPayload {
  return {
    generatedAt: new Date().toISOString(),
    oddsUpdatedAt: null,
    windowHours,
    matchCount: 0,
    rowCount: 0,
    rows: [],
  };
}
