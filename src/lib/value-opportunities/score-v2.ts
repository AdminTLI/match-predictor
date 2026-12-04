/**
 * Candidate Value / Reliability scores for offline backtest (not live board yet).
 *
 * Value  = same capped Edge+EV blend as spreadsheet OVR, but on staking pUsed.
 * Reliability = history-backed 0-100 from Wilson low + sample size (not raw model %).
 */

import {
  applySharpShrink,
  fairProbFromDecimalOdds,
} from "@/lib/glpm/market-models";
import type { ConfidenceLookup } from "@/lib/value-opportunities/confidence-layer";
import {
  KELLY_BOOK_SHARP_ALPHA,
  shrunkProbability,
} from "@/lib/value-opportunities/kelly-stake";

/** Sample size at which reliability's n-boost saturates. */
export const RELIABILITY_N_SATURATION = 40;

export type ReliabilityScoreResult = {
  /** 0-100. Zero when no history in the band. */
  reliabilityScore: number;
  wilsonLow: number;
  n: number;
  tier: ConfidenceLookup["tier"];
};

export type ValueScoreResult = {
  /** 0-100. Null when market odds are missing. */
  valueScore: number | null;
  /** Probability used for edge/EV (after sharp shrink + hist shrink). */
  pUsed: number;
  edgeFrac: number | null;
  ev: number | null;
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function cappedEdgeEvScore(prob: number, bookOdds: number): number {
  const marketProb = 1 / bookOdds;
  const edgeFrac = prob - marketProb;
  const ev = prob * bookOdds - 1;
  const raw = Math.round(
    Math.min(Math.max(edgeFrac, 0) / 0.2, 1) * 50 +
      Math.min(Math.max(ev, 0) / 0.3, 1) * 50
  );
  return Math.min(100, Math.max(0, raw));
}

/**
 * Reliability from walk-forward confidence lookup.
 * base = wilsonLow * 100; blend 70% base + 30% base * min(n/40, 1).
 * n=0 or tier none → 0.
 */
export function computeReliabilityScore(
  confidence: ConfidenceLookup
): ReliabilityScoreResult {
  const n = Number.isFinite(confidence.n) ? Math.max(0, confidence.n) : 0;
  const wilsonLow = clamp01(confidence.wilsonLow);
  const tier = confidence.tier;

  if (n <= 0 || tier === "none") {
    return { reliabilityScore: 0, wilsonLow, n, tier };
  }

  const base = wilsonLow * 100;
  const nFactor = Math.min(n / RELIABILITY_N_SATURATION, 1);
  const reliabilityScore = Math.round(
    Math.min(100, Math.max(0, 0.7 * base + 0.3 * base * nFactor))
  );

  return { reliabilityScore, wilsonLow, n, tier };
}

/**
 * Value score: OVR-style capped Edge+EV on pUsed (staking probability).
 * towardBook = sharp-shrink model toward 1/odds, then hist shrink via confidence.
 */
export function computeValueScore(input: {
  modelProb: number;
  bookOdds: number | null | undefined;
  confidence: ConfidenceLookup;
  sharpAlpha?: number;
}): ValueScoreResult {
  const modelProb = clamp01(input.modelProb);
  const bookOdds = input.bookOdds;

  if (
    bookOdds == null ||
    !Number.isFinite(bookOdds) ||
    bookOdds <= 1
  ) {
    const towardBookOnly = modelProb;
    const pUsed = shrunkProbability(towardBookOnly, input.confidence);
    return { valueScore: null, pUsed, edgeFrac: null, ev: null };
  }

  const bookFair = fairProbFromDecimalOdds(bookOdds);
  const alpha =
    input.sharpAlpha != null && Number.isFinite(input.sharpAlpha)
      ? Math.max(0, Math.min(0.5, input.sharpAlpha))
      : KELLY_BOOK_SHARP_ALPHA;
  const towardBook = applySharpShrink(modelProb, bookFair, alpha);
  const pUsed = shrunkProbability(towardBook, input.confidence);

  const marketProb = 1 / bookOdds;
  const edgeFrac = pUsed - marketProb;
  const ev = pUsed * bookOdds - 1;
  const valueScore = cappedEdgeEvScore(pUsed, bookOdds);

  return { valueScore, pUsed, edgeFrac, ev };
}
