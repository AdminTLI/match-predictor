const DAY_MS = 24 * 60 * 60 * 1000;

/** Days remaining until an instant, as a fraction so a daily job can catch a window. */
export function daysRemaining(iso: string, now: Date): number {
  const end = new Date(iso).getTime();
  if (!Number.isFinite(end)) return Number.NaN;
  return (end - now.getTime()) / DAY_MS;
}

/** 3-day reminder while more than 1 day remains, then the 1-day reminder. */
export function trialReminderDays(daysLeft: number): 3 | 1 | null {
  if (!Number.isFinite(daysLeft) || daysLeft <= 0) return null;
  if (daysLeft <= 1) return 1;
  if (daysLeft <= 3) return 3;
  return null;
}

/** 28-day reminder while more than 14 days remain, then the 14-day reminder. */
export function annualReminderDays(daysLeft: number): 28 | 14 | null {
  if (!Number.isFinite(daysLeft) || daysLeft <= 0) return null;
  if (daysLeft <= 14) return 14;
  if (daysLeft <= 28) return 28;
  return null;
}
