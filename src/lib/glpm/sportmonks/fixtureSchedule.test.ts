import { describe, expect, it } from "vitest";
import {
  isFinishedFixture,
  isNonPlayableFixture,
} from "@/lib/glpm/sportmonks/fixtureSchedule";

describe("fixtureSchedule state helpers", () => {
  it("treats FT and awarded as finished", () => {
    expect(isFinishedFixture({ id: 1, stateId: 5 })).toBe(true);
    expect(isFinishedFixture({ id: 1, stateId: 17, stateName: "Awarded" })).toBe(
      true
    );
  });

  it("does not treat postponed/cancelled/abandoned as finished", () => {
    expect(isFinishedFixture({ id: 1, stateId: 10 })).toBe(false);
    expect(isFinishedFixture({ id: 1, stateId: 12 })).toBe(false);
    expect(isFinishedFixture({ id: 1, stateId: 15 })).toBe(false);
  });

  it("flags non-playable upcoming states for value board", () => {
    expect(isNonPlayableFixture({ id: 1, stateId: 10 })).toBe(true);
    expect(isNonPlayableFixture({ id: 1, stateName: "Abandoned" })).toBe(true);
    expect(isNonPlayableFixture({ id: 1, stateId: 1, stateName: "Not Started" })).toBe(
      false
    );
  });
});
