import { describe, expect, it } from "vitest";
import { sessionIdsToRevokeForCap } from "./session-cap";

describe("sessionIdsToRevokeForCap", () => {
  it("keeps the first two sessions", () => {
    expect(
      sessionIdsToRevokeForCap([{ id: "a", created_at: "2026-01-01T00:00:00Z" }])
    ).toEqual([]);
  });

  it("revokes the oldest session on a third login", () => {
    expect(
      sessionIdsToRevokeForCap([
        { id: "old", created_at: "2026-01-01T00:00:00Z" },
        { id: "new", created_at: "2026-01-02T00:00:00Z" },
      ])
    ).toEqual(["old"]);
  });
});
