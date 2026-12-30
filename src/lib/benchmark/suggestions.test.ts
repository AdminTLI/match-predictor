import { describe, expect, it } from "vitest";
import { buildBenchmarkSuggestions } from "@/lib/benchmark/suggestions";

describe("buildBenchmarkSuggestions", () => {
  it("never mentions the platform or its selection thresholds", () => {
    const inputs = [
      {
        settled: 12,
        openCount: 3,
        byFamily: [
          { key: "BTTS", label: "BTTS", count: 8, pnl: -40, hitRate: 0.2 },
        ],
      },
      { settled: 0, openCount: 2 },
      { settled: 20, openCount: 0 },
    ];

    for (const input of inputs) {
      const tips = buildBenchmarkSuggestions(input);
      const blob = tips.map((t) => `${t.title} ${t.detail}`).join(" ");
      expect(tips.length).toBeGreaterThan(0);
      expect(blob).not.toMatch(/platform|benchmark/i);
      expect(blob).not.toMatch(/OVR/i);
      expect(blob).not.toMatch(/Reliability/i);
      expect(blob).not.toMatch(/(≥|>=|>)\s*[67]0/);
    }
  });
});
