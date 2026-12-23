import type { EntitlementFeatures } from "@/lib/billing/types";
import type { GlpmPredictUiPayload } from "@/lib/glpm/ui-types";
import type { CxBuiltFeatures } from "@/lib/glpm-cx/context-features";
import type { GlpmCxPredictPayload } from "@/lib/glpm-cx/run-cx-predict";

const CONTEXT_UI_KEYS = [
  "matchDate",
  "venueAltitudeM",
  "homeTravelKm",
  "awayTravelKm",
  "homeRestDays",
  "awayRestDays",
  "homeRestNote",
  "awayRestNote",
  "weatherSummary",
  "weatherDisplay",
  "restIsEstimated",
] as const;

function pickContext(context: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!context) return out;
  for (const key of CONTEXT_UI_KEYS) {
    if (key in context) out[key] = context[key];
  }
  return out;
}

function redactCxContext(context: CxBuiltFeatures): CxBuiltFeatures {
  return {
    matchDate: context.matchDate,
    homeRestDays: context.homeRestDays,
    awayRestDays: context.awayRestDays,
    homeRestNote: context.homeRestNote,
    awayRestNote: context.awayRestNote,
    restIsEstimated: context.restIsEstimated,
    homeTravelKm: context.homeTravelKm,
    awayTravelKm: context.awayTravelKm,
    venueAltitudeM: context.venueAltitudeM,
    weather: null,
    weatherSummary: context.weatherSummary,
    weatherDisplay: context.weatherDisplay,
    home: {
      restDays: context.homeRestDays,
      travelKm: context.homeTravelKm,
      restMult: 1,
      travelMult: 1,
      altitudeMult: 1,
      weatherMult: 1,
    },
    away: {
      restDays: context.awayRestDays,
      travelKm: context.awayTravelKm,
      restMult: 1,
      travelMult: 1,
      altitudeMult: 1,
      weatherMult: 1,
    },
  };
}

export function redactPredictUiPayload(payload: GlpmPredictUiPayload): GlpmPredictUiPayload {
  return {
    ...payload,
    homeTeam: {
      ...payload.homeTeam,
      metadata: {},
    },
    awayTeam: {
      ...payload.awayTeam,
      metadata: {},
    },
    context: pickContext(payload.context),
  };
}

export function redactCxPredictPayload(
  payload: GlpmCxPredictPayload,
  features: Pick<EntitlementFeatures, "allowPredictCore" | "allowPredictValueSection">
): GlpmCxPredictPayload {
  return {
    ...payload,
    base: redactPredictUiPayload(payload.base),
    context: redactCxContext(payload.context),
    confidenceLayer: features.allowPredictValueSection ? payload.confidenceLayer : null,
  };
}
