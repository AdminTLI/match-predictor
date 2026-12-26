import { describe, expect, it } from "vitest";
import {
  hashCompletionToken,
  isCompletionTokenExpired,
  parseCompleteRegistration,
  suggestedUsernameFromPreferredName,
} from "./beta-completion";

describe("beta completion helpers", () => {
  it("hashes tokens stably", () => {
    expect(hashCompletionToken("abc")).toBe(hashCompletionToken("abc"));
    expect(hashCompletionToken("abc")).not.toBe(hashCompletionToken("abd"));
  });

  it("treats missing or past expiry as expired", () => {
    expect(isCompletionTokenExpired(null)).toBe(true);
    expect(isCompletionTokenExpired("2020-01-01T00:00:00.000Z")).toBe(true);
    expect(isCompletionTokenExpired(new Date(Date.now() + 60_000).toISOString())).toBe(false);
  });

  it("requires username, password, name, country, and disclaimer", () => {
    const valid = {
      token: "token",
      username: "ada",
      password: "password1",
      fullName: "Ada Lovelace",
      country: "Netherlands",
      acceptDisclaimer: true,
    };
    expect(parseCompleteRegistration(valid).ok).toBe(true);
    expect(parseCompleteRegistration({ ...valid, username: "a" }).ok).toBe(false);
    expect(parseCompleteRegistration({ ...valid, password: "short" }).ok).toBe(false);
    expect(parseCompleteRegistration({ ...valid, fullName: "" }).ok).toBe(false);
    expect(parseCompleteRegistration({ ...valid, country: "" }).ok).toBe(false);
    expect(parseCompleteRegistration({ ...valid, acceptDisclaimer: false }).ok).toBe(false);
  });

  it("suggests a username from the /beta handle and leaves unusable values empty", () => {
    expect(suggestedUsernameFromPreferredName("  matchfox  ")).toBe("matchfox");
    expect(suggestedUsernameFromPreferredName("Ada Lovelace")).toBe("Ada Lovelace");
    expect(suggestedUsernameFromPreferredName("ab")).toBe("");
    expect(suggestedUsernameFromPreferredName("name@example.com")).toBe("");
    expect(suggestedUsernameFromPreferredName(null)).toBe("");
  });
});
