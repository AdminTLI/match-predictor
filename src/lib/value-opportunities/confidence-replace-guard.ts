/**
 * Guard against overwriting a mature / donor-seeded confidence layer with a
 * tiny local evaluation sample (common for newly onboarded leagues).
 */
import type { ConfidenceLayerConfig } from "@/lib/value-opportunities/confidence-layer";

/** Absolute floor before a local rebuild may replace a seeded/mature layer. */
export const MIN_LOCAL_LINES_TO_REPLACE = 500;
/** Relative floor vs previous trainN (whichever is higher with the absolute floor). */
export const MIN_LOCAL_FRACTION_OF_PREV = 0.25;

export function isSeededConfidenceLayer(
  layer: ConfidenceLayerConfig | null | undefined
): boolean {
  return Boolean(layer?.version?.includes("-seeded-"));
}

export function shouldKeepExistingConfidenceLayer(input: {
  previous: ConfidenceLayerConfig | null | undefined;
  localLineCount: number;
  force?: boolean;
}): { keep: boolean; reason: string; minLines: number } {
  if (input.force) {
    return { keep: false, reason: "force", minLines: 0 };
  }
  const prev = input.previous;
  const prevTrain = Number(prev?.trainN ?? 0);
  const prevMarkets = Object.keys(prev?.markets ?? {}).length;
  if (!prev || prevMarkets === 0 || prevTrain <= 0) {
    return { keep: false, reason: "no prior layer", minLines: 0 };
  }

  const minLines = Math.max(
    MIN_LOCAL_LINES_TO_REPLACE,
    Math.ceil(prevTrain * MIN_LOCAL_FRACTION_OF_PREV)
  );
  if (input.localLineCount >= minLines) {
    return {
      keep: false,
      reason: `local sample ${input.localLineCount} >= ${minLines}`,
      minLines,
    };
  }

  const seeded = isSeededConfidenceLayer(prev);
  return {
    keep: true,
    minLines,
    reason: seeded
      ? `keeping donor seed (${prev.version}, trainN=${prevTrain}); local locked lines=${input.localLineCount} < ${minLines}`
      : `keeping mature layer (${prev.version}, trainN=${prevTrain}); local locked lines=${input.localLineCount} < ${minLines}`,
  };
}
