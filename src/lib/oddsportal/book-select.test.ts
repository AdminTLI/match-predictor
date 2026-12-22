import { describe, expect, it } from "vitest";
import { pickConsensusDecimal } from "@/lib/oddsportal/book-select";

describe("pickConsensusDecimal", () => {
  it("medians bet365 with other trusted Europeans when prices cluster", () => {
    const pick = pickConsensusDecimal(
      { "16": 2.1, "27": 2.0, "899": 2.5 },
      { "16": "bet365", "27": "Unibet", "899": "Cloudbet" }
    );
    expect(pick?.method).toBe("eu_median");
    expect(pick?.price).toBe(2.05);
  });

  it("uses bet365 alone when it is the only trusted book", () => {
    const pick = pickConsensusDecimal(
      { "16": 2.1, "899": 2.5 },
      { "16": "bet365", "899": "Cloudbet" }
    );
    expect(pick?.book).toBe("bet365");
    expect(pick?.method).toBe("bet365");
  });

  it("uses median across trusted non-crypto books", () => {
    const pick = pickConsensusDecimal(
      { "3": 2.0, "27": 2.2, "899": 3.0 },
      { "899": "Cloudbet" }
    );
    expect(pick?.method).toBe("eu_median");
    expect(pick?.price).toBe(2.1);
  });
});