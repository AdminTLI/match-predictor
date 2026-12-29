/**
 * Google treats robots.txt Disallow values as prefixes, so `/league` would also
 * block `/leagues`. Use end-anchors and child/query forms instead.
 */
export const GATED_ROBOTS_PATHS = [
  "/home",
  "/predict",
  "/league",
  "/predictions",
  "/reports",
  "/world-cup",
  "/nations-league",
  "/value",
  "/portfolio",
  "/billing",
  "/profile",
  "/admin",
  "/teams",
  "/legal/accept",
] as const;

export const ROBOTS_ALLOW_PATHS = ["/", "/leagues", "/leagues/"] as const;

export function gatedRobotsDisallows(): string[] {
  const rules = ["/api/"];
  for (const path of GATED_ROBOTS_PATHS) {
    rules.push(`${path}$`, `${path}/`, `${path}?`);
  }
  return rules;
}

/** Minimal Google-style matcher for tests: prefix, `*`, and trailing `$`. */
export function robotsPathMatches(pattern: string, pathname: string): boolean {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const endAnchored = pattern.endsWith("$");
  const raw = endAnchored ? pattern.slice(0, -1) : pattern;
  const escaped = raw.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  const regex = new RegExp(`^${escaped}${endAnchored ? "$" : ""}`);
  return regex.test(path);
}

export function isRobotsPathAllowed(
  pathname: string,
  allow: readonly string[],
  disallow: readonly string[]
): boolean {
  let bestAllow = -1;
  let bestDisallow = -1;
  for (const rule of allow) {
    if (robotsPathMatches(rule, pathname)) {
      bestAllow = Math.max(bestAllow, rule.replace(/\$$/, "").length);
    }
  }
  for (const rule of disallow) {
    if (robotsPathMatches(rule, pathname)) {
      bestDisallow = Math.max(bestDisallow, rule.replace(/\$$/, "").length);
    }
  }
  if (bestAllow < 0 && bestDisallow < 0) return true;
  if (bestAllow === bestDisallow) return bestAllow >= 0;
  return bestAllow > bestDisallow;
}
