import { describe, expect, it } from "vitest";
import {
  isDisposableEmail,
  normalizeEmailForAbuse,
} from "@/lib/billing/intro-abuse";

describe("intro abuse email helpers", () => {
  it("normalizes gmail dots and plus tags", () => {
    expect(normalizeEmailForAbuse("Danish.Samsudin+test@gmail.com")).toBe(
      "danishsamsudin@gmail.com"
    );
    expect(normalizeEmailForAbuse("a.b@googlemail.com")).toBe("ab@gmail.com");
  });

  it("lowercases other domains without collapsing dots", () => {
    expect(normalizeEmailForAbuse("Danish.Samsudin@outlook.com")).toBe(
      "danish.samsudin@outlook.com"
    );
  });

  it("flags disposable domains", () => {
    expect(isDisposableEmail("x@mailinator.com")).toBe(true);
    expect(isDisposableEmail("you@beyondxg.com")).toBe(false);
  });
});
