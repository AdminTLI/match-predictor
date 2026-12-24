/**
 * Hydrate a full GLPM-CX UI payload from the latest current-version prediction history row.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import type { GlpmCxPredictPayload } from "@/lib/glpm-cx/run-cx-predict";
import { CX_MODEL_VERSION } from "@/lib/glpm-cx/apply-cx";
import { loadMatchWeatherTimeline } from "@/lib/glpm/match-weather-timeline-load";
import {
  MATCH_WEATHER_PAD_MIN,
  MATCH_WEATHER_STEP_MIN,
} from "@/lib/prediction/match-weather-timeline";

type Client = SupabaseClient<Database>;

function isFullUiPayload(value: unknown): value is GlpmCxPredictPayload {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    v.base != null &&
    typeof v.base === "object" &&
    v.cx != null &&
    typeof v.cx === "object" &&
    v.insights != null &&
    typeof v.insights === "object" &&
    v.satellites != null &&
    typeof v.satellites === "object"
  );
}

/** Hydrate only when this row is the latest current-version CX snapshot and stores a full UI payload. */
export function canHydrateLatestCxUiPayload(row: {
  model_version?: string | null;
  breakdown?: unknown;
}): boolean {
  if (row.model_version != null && row.model_version !== CX_MODEL_VERSION) {
    return false;
  }
  const breakdown =
    row.breakdown && typeof row.breakdown === "object"
      ? (row.breakdown as Record<string, unknown>)
      : null;
  const ui = breakdown?.uiPayload;
  return isFullUiPayload(ui) && ui.cx.modelVersion === CX_MODEL_VERSION;
}

/**
 * Latest current-version CX row for this fixture, but only when it stores a full
 * UI payload. A newer lite snapshot must not fall back to an older Predict run.
 */
export async function loadSameDayCxUiPayload(
  client: Client,
  matchSmId: number
): Promise<GlpmCxPredictPayload | null> {
  if (!Number.isFinite(matchSmId) || matchSmId <= 0) return null;

  const { data, error } = await client
    .from("glpm_cx_prediction_history")
    .select("breakdown,executed_at,model_version")
    .eq("match_sm_id", matchSmId)
    .eq("model_version", CX_MODEL_VERSION)
    .order("executed_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data || !canHydrateLatestCxUiPayload(data)) return null;

  const breakdown = data.breakdown as Record<string, unknown> | null;
  const ui = breakdown?.uiPayload;
  if (!isFullUiPayload(ui)) return null;

  const hydrated: GlpmCxPredictPayload = {
    ...ui,
    predictionId: ui.predictionId ?? null,
    executedAt: ui.executedAt ?? data.executed_at ?? new Date().toISOString(),
  };
  return attachWeatherTimeline(client, hydrated, matchSmId);
}

async function attachWeatherTimeline(
  client: Client,
  payload: GlpmCxPredictPayload,
  matchSmId: number
): Promise<GlpmCxPredictPayload> {
  const existing = payload.context.weatherDisplay?.timeline ?? [];
  const existingStep =
    existing.length >= 2 ? existing[1].offsetMin - existing[0].offsetMin : null;
  const hasPad = existing[0]?.offsetMin === -MATCH_WEATHER_PAD_MIN;
  if (existing.length && existingStep === MATCH_WEATHER_STEP_MIN && hasPad) return payload;
  try {
    const loaded = await loadMatchWeatherTimeline(client, matchSmId);
    if (!loaded) return payload;
    const current = payload.context.weatherDisplay;
    return {
      ...payload,
      context: {
        ...payload.context,
        weatherDisplay: {
          status: current?.status === "available" ? "available" : current?.status ?? "available",
          condition:
            current?.condition ??
            loaded.slots.find((slot) => slot.offsetMin === 0)?.condition ??
            loaded.slots[0]?.condition ??
            null,
          tempC:
            current?.tempC ??
            loaded.slots.find((slot) => slot.offsetMin === 0)?.tempC ??
            loaded.slots[0]?.tempC ??
            null,
          precipMm:
            current?.precipMm ??
            loaded.slots.find((slot) => slot.offsetMin === 0)?.precipMm ??
            loaded.slots[0]?.precipMm ??
            null,
          windKph:
            current?.windKph ??
            loaded.slots.find((slot) => slot.offsetMin === 0)?.windKph ??
            loaded.slots[0]?.windKph ??
            null,
          modelEffect: current?.modelEffect ?? "Conditions shown separately from the model effect",
          source: current?.source ?? "open-meteo",
          kickoffAt: loaded.kickoffAt,
          endsAt: loaded.endsAt,
          timeline: loaded.slots,
        },
      },
    };
  } catch {
    return payload;
  }
}
