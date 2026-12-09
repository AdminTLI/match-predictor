import { describe, expect, it } from "vitest";
import { parseCommitSlip } from "@/lib/portfolio/schemas";

describe("parseCommitSlip", () => {
  it("accepts line stake overrides for atomic commit", () => {
    const parsed = parseCommitSlip({
      lines: [
        {
          id: "11111111-1111-1111-1111-111111111111",
          stake: 2.5,
          bookOdds: 1.9,
        },
      ],
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.lines).toEqual([
      {
        id: "11111111-1111-1111-1111-111111111111",
        stake: 2.5,
        bookOdds: 1.9,
      },
    ]);
  });

  it("accepts EU decimal stakes", () => {
    const parsed = parseCommitSlip({
      lines: [
        {
          id: "11111111-1111-1111-1111-111111111111",
          stake: "2,50",
        },
      ],
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.lines?.[0]?.stake).toBe(2.5);
  });
});
