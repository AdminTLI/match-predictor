import { describe, expect, it } from "vitest";
import {
  createUnsubscribeToken,
  verifyUnsubscribeToken,
} from "@/lib/email/unsubscribe";

describe("unsubscribe tokens", () => {
  it("verifies a token for the same email", () => {
    const token = createUnsubscribeToken("Reader@Example.com", "test-secret");
    expect(token).toBeTruthy();
    expect(verifyUnsubscribeToken("reader@example.com", token ?? "", "test-secret")).toBe(true);
    expect(verifyUnsubscribeToken("other@example.com", token ?? "", "test-secret")).toBe(false);
  });
});
