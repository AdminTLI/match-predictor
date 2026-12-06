import { describe, expect, it } from "vitest";
import {
  shouldKeepExistingConfidenceLayer,
} from "@/lib/value-opportunities/confidence-replace-guard";
import type { ConfidenceLayerConfig } from "@/lib/value-opportunities/confidence-layer";

function layer(
  partial: Partial<ConfidenceLayerConfig> & { version: string; trainN: number }
): ConfidenceLayerConfig {
  return {
    computedAt: "2026-12-06T00:00:00Z",
    holdoutN: 0,
    markets: { "1x2-home": { marketKey: "1x2-home", n: 10, bins: [], strongFloor: null, moderateFloor: null, weakFloor: null } },
    ...partial,
  };
}

describe("shouldKeepExistingConfidenceLayer", () => {
  it("keeps a donor seed when local sample is tiny", () => {
    const prev = layer({
      version: "glpm-la-liga-confidence-seeded-1",
      trainN: 4077,
    });
    const r = shouldKeepExistingConfidenceLayer({
      previous: prev,
      localLineCount: 70,
    });
    expect(r.keep).toBe(true);
    expect(r.minLines).toBeGreaterThan(70);
  });

  it("allows replace once local sample clears the floor", () => {
    const prev = layer({
      version: "glpm-la-liga-confidence-seeded-1",
      trainN: 4077,
    });
    const r = shouldKeepExistingConfidenceLayer({
      previous: prev,
      localLineCount: 1200,
    });
    expect(r.keep).toBe(false);
  });

  it("force bypasses the guard", () => {
    const prev = layer({
      version: "glpm-la-liga-confidence-seeded-1",
      trainN: 4077,
    });
    expect(
      shouldKeepExistingConfidenceLayer({
        previous: prev,
        localLineCount: 10,
        force: true,
      }).keep
    ).toBe(false);
  });
});
