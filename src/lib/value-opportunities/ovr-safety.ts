/**
 * Spreadsheet OVR (and legacy Safety) from the old Toto weekly sheets.
 *
 * Excel (probabilities as fractions 0-1):
 *   Edge = modelProb - marketProb
 *   EV   = modelProb * marketOdds - 1
 *   OVR  = ROUND( MIN(MAX(Edge,0)/20%,1)*50 + MIN(MAX(EV,0)/30%,1)*50 , 0 )
 *   Safety = ROUND(modelProb * 100, 0)  - legacy only; Value Board uses
 *            Reliability from score-v2 (Wilson / sample size) instead.
 *
 * Stake rating is intentionally not recomputed.
 */

export type OvrSafetyResult = {
  /** 0-100. Null when market odds are missing (cannot score EV/edge). */
  ovrScore: number | null;
  /** 0-100 model probability percent. */
  safetyScore: number;
  /** Model − market, as a fraction (e.g. 0.05 = +5pp). */
  edgeFrac: number | null;
  /** modelProb * marketOdds − 1. */
  ev: number | null;
};

export function computeOvrSafety(input: {
  modelProb: number;
  bookOdds: number | null | undefined;
}): OvrSafetyResult {
  const modelProb = input.modelProb;
  const safetyScore = Number.isFinite(modelProb)
    ? Math.round(Math.min(Math.max(modelProb, 0), 1) * 100)
    : 0;

  const bookOdds = input.bookOdds;
  if (
    bookOdds == null ||
    !Number.isFinite(bookOdds) ||
    bookOdds <= 1 ||
    !Number.isFinite(modelProb)
  ) {
    return { ovrScore: null, safetyScore, edgeFrac: null, ev: null };
  }

  const marketProb = 1 / bookOdds;
  const edgeFrac = modelProb - marketProb;
  const ev = modelProb * bookOdds - 1;
  const ovrScore = Math.round(
    Math.min(Math.max(edgeFrac, 0) / 0.2, 1) * 50 +
      Math.min(Math.max(ev, 0) / 0.3, 1) * 50
  );

  return {
    ovrScore: Math.min(100, Math.max(0, ovrScore)),
    safetyScore,
    edgeFrac,
    ev,
  };
}
