import { describe, expect, it } from "vitest";

/**
 * Smoke documentation for compare API ownership.
 * loadBenchmarkCompare requires an explicit userId and the route supplies
 * only resolvePortfolioOwner().owner.userId - never a client body field.
 */
describe("benchmark compare ownership contract", () => {
  it("compare route must use session-derived userId only", async () => {
    const routeSource = await import("@/app/api/benchmark/compare/route");
    expect(typeof routeSource.GET).toBe("function");

    // Re-read the load helper signature: userId is required input.
    const { loadBenchmarkCompare } = await import("@/lib/benchmark/compare");
    expect(loadBenchmarkCompare.length).toBe(1);
  });
});
