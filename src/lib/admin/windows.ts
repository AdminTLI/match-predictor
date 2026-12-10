export const ADMIN_WINDOWS = ["7d", "30d", "season", "all"] as const;

export type AdminWindow = (typeof ADMIN_WINDOWS)[number];

export const DEFAULT_ADMIN_WINDOW: AdminWindow = "30d";

const WINDOW_MS: Record<"7d" | "30d", number> = {
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

/** Approximate 2026/27 season open (UTC). */
const SEASON_2026_27_START = new Date("2026-08-01T00:00:00.000Z");

export function isAdminWindow(value: string): value is AdminWindow {
  return (ADMIN_WINDOWS as readonly string[]).includes(value);
}

export function parseAdminWindow(
  raw: string | null | undefined
): AdminWindow {
  if (raw && isAdminWindow(raw)) return raw;
  return DEFAULT_ADMIN_WINDOW;
}

export function adminWindowRange(
  window: AdminWindow,
  now: Date = new Date()
): { from: Date | null; to: Date; fromIso: string | null; toIso: string } {
  const to = now;
  const toIso = to.toISOString();

  if (window === "all") {
    return { from: null, to, fromIso: null, toIso };
  }

  if (window === "season") {
    const from =
      to.getTime() < SEASON_2026_27_START.getTime()
        ? new Date(to.getTime() - WINDOW_MS["30d"])
        : SEASON_2026_27_START;
    return { from, to, fromIso: from.toISOString(), toIso };
  }

  const from = new Date(to.getTime() - WINDOW_MS[window]);
  return { from, to, fromIso: from.toISOString(), toIso };
}

export function settledAtInAdminWindow(
  settledAt: string | null | undefined,
  fromIso: string | null,
  toIso: string
): boolean {
  if (!settledAt) return false;
  if (fromIso && settledAt < fromIso) return false;
  return settledAt <= toIso;
}
