import { describe, expect, it } from "vitest";
import {
  gatedRobotsDisallows,
  isRobotsPathAllowed,
  ROBOTS_ALLOW_PATHS,
  robotsPathMatches,
} from "@/lib/marketing/robots-rules";

const DISALLOW = gatedRobotsDisallows();

describe("robots path matching", () => {
  it("treats a bare prefix as matching sibling paths", () => {
    expect(robotsPathMatches("/league", "/leagues")).toBe(true);
    expect(robotsPathMatches("/league", "/leagues/premier-league")).toBe(true);
  });

  it("keeps gated app routes blocked without hiding public league pages", () => {
    expect(isRobotsPathAllowed("/league", ROBOTS_ALLOW_PATHS, DISALLOW)).toBe(false);
    expect(isRobotsPathAllowed("/league/table", ROBOTS_ALLOW_PATHS, DISALLOW)).toBe(false);
    expect(isRobotsPathAllowed("/home", ROBOTS_ALLOW_PATHS, DISALLOW)).toBe(false);
    expect(isRobotsPathAllowed("/teams/arsenal", ROBOTS_ALLOW_PATHS, DISALLOW)).toBe(false);
    expect(isRobotsPathAllowed("/api/glpm/predict", ROBOTS_ALLOW_PATHS, DISALLOW)).toBe(false);

    expect(isRobotsPathAllowed("/", ROBOTS_ALLOW_PATHS, DISALLOW)).toBe(true);
    expect(isRobotsPathAllowed("/leagues", ROBOTS_ALLOW_PATHS, DISALLOW)).toBe(true);
    expect(isRobotsPathAllowed("/leagues/premier-league", ROBOTS_ALLOW_PATHS, DISALLOW)).toBe(
      true
    );
    expect(isRobotsPathAllowed("/guides/value-opportunities", ROBOTS_ALLOW_PATHS, DISALLOW)).toBe(
      true
    );
    expect(isRobotsPathAllowed("/features", ROBOTS_ALLOW_PATHS, DISALLOW)).toBe(true);
  });
});
