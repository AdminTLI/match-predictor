import { describe, expect, it } from "vitest";
import { parseEmailChange, parsePasswordChange, parseProfileUpdate } from "./profile";

describe("profile parsers", () => {
  it("accepts a valid profile update", () => {
    const parsed = parseProfileUpdate({
      username: "ada",
      fullName: "Ada Lovelace",
      phone: " +31 20 000 0000 ",
      country: "Netherlands",
      marketingOptIn: true,
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.username).toBe("ada");
      expect(parsed.data.phone).toBe("+31 20 000 0000");
      expect(parsed.data.marketingOptIn).toBe(true);
    }
  });

  it("rejects short usernames, @ handles, and unknown countries", () => {
    expect(parseProfileUpdate({ username: "a", fullName: "Ada" }).ok).toBe(false);
    expect(parseProfileUpdate({ username: "ada@mail", fullName: "Ada" }).ok).toBe(false);
    expect(parseProfileUpdate({ username: "ada", fullName: "" }).ok).toBe(false);
    expect(
      parseProfileUpdate({ username: "ada", fullName: "Ada", country: "Atlantis" }).ok
    ).toBe(false);
  });

  it("keeps a previously saved country that is not on the current list", () => {
    const parsed = parseProfileUpdate(
      { username: "ada", fullName: "Ada", country: "Legacy Land" },
      "Legacy Land"
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data.country).toBe("Legacy Land");
  });

  it("requires a valid email and current password", () => {
    expect(parseEmailChange({ email: "not-an-email", currentPassword: "secret" }).ok).toBe(false);
    expect(parseEmailChange({ email: "ada@example.com", currentPassword: "" }).ok).toBe(false);
    const parsed = parseEmailChange({
      email: " Ada@Example.com ",
      currentPassword: "secret-pass",
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.email).toBe("ada@example.com");
  });

  it("requires a new password that differs from the current one", () => {
    expect(
      parsePasswordChange({ currentPassword: "old-pass", newPassword: "short" }).ok
    ).toBe(false);
    expect(
      parsePasswordChange({ currentPassword: "same-pass", newPassword: "same-pass" }).ok
    ).toBe(false);
    expect(
      parsePasswordChange({ currentPassword: "old-pass1", newPassword: "new-pass1" }).ok
    ).toBe(true);
  });
});
