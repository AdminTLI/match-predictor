import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "./session";

const SECRET = "unit-test-secret-value";

describe("session tamper resistance", () => {
  it("rejects empty and garbage tokens", async () => {
    expect(await verifySessionToken("", SECRET)).toBeNull();
    expect(await verifySessionToken("not-a-token", SECRET)).toBeNull();
    expect(await verifySessionToken("a.b", SECRET)).toBeNull();
  });

  it("rejects signature tampering", async () => {
    const token = await createSessionToken("admin", SECRET, "admin");
    const [payload, sig] = token.split(".");
    const flipped = sig!.endsWith("a") ? `${sig!.slice(0, -1)}b` : `${sig!.slice(0, -1)}a`;
    expect(await verifySessionToken(`${payload}.${flipped}`, SECRET)).toBeNull();
  });

  it("accepts a freshly signed token", async () => {
    const token = await createSessionToken("admin", SECRET, "admin");
    const session = await verifySessionToken(token, SECRET);
    expect(session?.sub).toBe("admin");
    expect(session?.role).toBe("admin");
  });
});
