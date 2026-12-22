import { describe, expect, it } from "vitest";
import { buildAnnualThenMonthlyPhases } from "./annual-schedule";

describe("buildAnnualThenMonthlyPhases", () => {
  it("keeps the prepaid annual phase, then switches to monthly", () => {
    const phases = buildAnnualThenMonthlyPhases({
      annualPriceId: "price_annual",
      monthlyPriceId: "price_monthly",
      startDate: 100,
      endDate: 200,
    });
    expect(phases).toHaveLength(2);
    expect(phases[0]?.items?.[0]?.price).toBe("price_annual");
    expect(phases[0]?.end_date).toBe(200);
    expect(phases[1]?.items?.[0]?.price).toBe("price_monthly");
    expect(phases[1]?.end_date).toBeUndefined();
  });
});
