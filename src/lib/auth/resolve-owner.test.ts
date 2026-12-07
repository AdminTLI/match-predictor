import { describe, expect, it } from "vitest";
import { parseSlipItemUpsert, parseFollowUpsert } from "@/lib/portfolio/schemas";

describe("portfolio schemas ignore spoofed user ids", () => {
  it("does not surface userId from slip body", () => {
    const parsed = parseSlipItemUpsert({
      userId: "attacker",
      user_id: "attacker",
      matchSmId: 12,
      rowId: "1x2-home",
      marketLabel: "Home",
      bookOdds: 2.1,
      stake: 25,
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data).not.toHaveProperty("userId");
    expect(parsed.data).not.toHaveProperty("user_id");
    expect(parsed.data.matchSmId).toBe(12);
    expect(parsed.data.stake).toBe(25);
  });

  it("does not surface userId from follow body", () => {
    const parsed = parseFollowUpsert({
      username: "other",
      matchSmId: 99,
      homeTeamName: "A",
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.matchSmId).toBe(99);
    expect(Object.keys(parsed.data)).not.toContain("username");
  });
});
