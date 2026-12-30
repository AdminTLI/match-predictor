/**
 * Live scoreboard clock: HT with no minute, stoppage as 45'+1 / 90'+1.
 * Do not add SportMonks `time_added` (announced extra) onto `minutes`.
 */

import { SM_STATE } from "@/lib/sportmonks/fixture-states";

export type LiveClockPhase = "1h" | "ht" | "2h" | "et" | "pen" | "live";

export type ParsedLiveClock = {
  phase: LiveClockPhase;
  /** Pill text, e.g. "HT", "32'", "45'+2", "67'", "90'+3". */
  label: string;
  aria: string;
  /** Elapsed minute for the timeline rail (45 at HT). */
  elapsedMinute: number | null;
};

type PeriodLike = {
  ticking?: boolean;
  minutes?: number | null;
};

function normStatus(status: string | null | undefined): string {
  return (status ?? "").trim().toLowerCase();
}

function isHalfTime(stateId: number | null | undefined, status: string | null | undefined): boolean {
  if (stateId === SM_STATE.HT) return true;
  const s = normStatus(status);
  return s === "ht" || s === "half time" || s === "halftime" || s === "half-time";
}

function isPenalties(stateId: number | null | undefined, status: string | null | undefined): boolean {
  if (stateId === SM_STATE.PENDING) return false;
  if (stateId === SM_STATE.INPLAY_PENALTIES || stateId === SM_STATE.PEN_BREAK) return true;
  const s = normStatus(status);
  if (s === "pending") return false;
  // Bare "PEN" is also Pending's short_name. Only trust long labels.
  return (
    s === "penalties" ||
    s === "penalty shootout" ||
    s === "inplay penalties" ||
    s === "inplay_penalties" ||
    s === "after penalties"
  );
}

function isExtraTime(stateId: number | null | undefined, status: string | null | undefined): boolean {
  if (
    stateId === SM_STATE.INPLAY_ET ||
    stateId === SM_STATE.EXTRA_TIME_BREAK ||
    stateId === SM_STATE.INPLAY_ET_2ND_HALF
  ) {
    return true;
  }
  const s = normStatus(status);
  return s === "et" || s.startsWith("extra") || s.includes("extra time") || s === "2et";
}

function isFirstHalf(stateId: number | null | undefined, status: string | null | undefined): boolean {
  if (stateId === SM_STATE.INPLAY_1ST_HALF) return true;
  const s = normStatus(status);
  return s === "1st half" || s === "first half" || s === "1h" || s === "1st";
}

function isSecondHalf(stateId: number | null | undefined, status: string | null | undefined): boolean {
  if (stateId === SM_STATE.INPLAY_2ND_HALF) return true;
  const s = normStatus(status);
  return s === "2nd half" || s === "second half" || s === "2h" || s === "2nd";
}

export function formatStoppageClock(regulation: number, extra: number): string {
  if (extra > 0) return `${regulation}'+${extra}`;
  return `${regulation}'`;
}

function splitAtRegulation(elapsed: number, regulation: number): { minute: number; extra: number } {
  if (elapsed > regulation) {
    return { minute: regulation, extra: elapsed - regulation };
  }
  return { minute: elapsed, extra: 0 };
}

function periodMinutes(payload: unknown): number | null {
  const periods = (payload as { periods?: PeriodLike[] } | null)?.periods ?? [];
  if (!periods.length) return null;
  const chosen = periods.find((p) => p.ticking) ?? periods[periods.length - 1];
  if (chosen?.minutes == null) return null;
  return Math.round(chosen.minutes);
}

function elapsedForSecondHalf(raw: number): number {
  // SportMonks may send period-relative minutes (0-45+) or match-absolute (46-90+).
  if (raw <= 45) return 45 + raw;
  return raw;
}

function elapsedForExtraTime(raw: number): { regulation: number; extra: number; elapsed: number } {
  if (raw > 120) {
    const split = splitAtRegulation(raw, 120);
    return { regulation: split.minute, extra: split.extra, elapsed: raw };
  }
  if (raw > 105) {
    const split = splitAtRegulation(raw, 105);
    return { regulation: split.minute, extra: split.extra, elapsed: raw };
  }
  if (raw > 90) {
    const split = splitAtRegulation(raw, 90);
    return { regulation: split.minute, extra: split.extra, elapsed: raw };
  }
  return { regulation: raw, extra: 0, elapsed: raw };
}

export function matchClockLabel(
  match: {
    clockLabel?: string | null;
    statusLabel: string;
    minute: number | null;
  },
  phase: "live" | "finished"
): string {
  if (phase === "finished") return match.clockLabel || match.statusLabel || "FT";
  if (match.clockLabel) return match.clockLabel;
  return parseLiveClock({
    status: match.statusLabel,
    fallbackMinute: match.minute,
  }).label;
}

export function parseLiveClock(input: {
  stateId?: number | null;
  status?: string | null;
  payload?: unknown;
  /** Fallback when periods are missing (already-mapped elapsed minute). */
  fallbackMinute?: number | null;
}): ParsedLiveClock {
  const stateId = input.stateId ?? null;
  const status = input.status ?? null;

  if (isPenalties(stateId, status)) {
    return { phase: "pen", label: "PEN", aria: "Penalties", elapsedMinute: null };
  }

  if (isHalfTime(stateId, status)) {
    return { phase: "ht", label: "HT", aria: "Half time", elapsedMinute: 45 };
  }

  const raw = periodMinutes(input.payload) ?? input.fallbackMinute ?? null;

  if (isExtraTime(stateId, status)) {
    if (raw == null) {
      return { phase: "et", label: "ET", aria: "Extra time", elapsedMinute: 90 };
    }
    const { regulation, extra, elapsed } = elapsedForExtraTime(raw);
    return {
      phase: "et",
      label: formatStoppageClock(regulation, extra),
      aria:
        extra > 0
          ? `Extra time ${regulation} plus ${extra}`
          : `Extra time ${regulation} minutes`,
      elapsedMinute: elapsed,
    };
  }

  if (isFirstHalf(stateId, status)) {
    if (raw == null) {
      return { phase: "1h", label: "LIVE", aria: "First half", elapsedMinute: null };
    }
    const { minute, extra } = splitAtRegulation(raw, 45);
    return {
      phase: "1h",
      label: formatStoppageClock(minute, extra),
      aria: extra > 0 ? `${minute} plus ${extra}` : `${minute} minutes`,
      elapsedMinute: raw,
    };
  }

  if (isSecondHalf(stateId, status)) {
    if (raw == null) {
      return { phase: "2h", label: "LIVE", aria: "Second half", elapsedMinute: null };
    }
    const elapsed = elapsedForSecondHalf(raw);
    const { minute, extra } = splitAtRegulation(elapsed, 90);
    return {
      phase: "2h",
      label: formatStoppageClock(minute, extra),
      aria: extra > 0 ? `${minute} plus ${extra}` : `${minute} minutes`,
      elapsedMinute: elapsed,
    };
  }

  if (raw == null) {
    const rawStatus = (status ?? "").trim();
    const s = rawStatus.toLowerCase() === "ns" ? "Not Started" : rawStatus;
    return {
      phase: "live",
      // Full status text: the pill sizes to its content, so never cut it mid-word.
      label: s || "LIVE",
      aria: s || "Live",
      elapsedMinute: null,
    };
  }

  const { minute, extra } = splitAtRegulation(raw, raw > 45 ? 90 : 45);
  return {
    phase: "live",
    label: formatStoppageClock(minute, extra),
    aria: extra > 0 ? `${minute} plus ${extra}` : `${minute} minutes`,
    elapsedMinute: raw,
  };
}
