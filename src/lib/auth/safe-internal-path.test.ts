import { describe, expect, it } from "vitest";
import { safeInternalPath } from "./safe-internal-path";

describe("safeInternalPath", () => {
  it("allows normal internal paths", () => {
    expect(safeInternalPath("/home")).toBe("/home");
    expect(safeInternalPath("/predict?x=1")).toBe("/predict?x=1");
  });

  it("rejects open redirects and weird schemes", () => {
    expect(safeInternalPath("//evil.com")).toBe("/home");
    expect(safeInternalPath("https://evil.com")).toBe("/home");
    expect(safeInternalPath("/\\evil")).toBe("/home");
    expect(safeInternalPath("/ho\nme")).toBe("/home");
    expect(safeInternalPath("not-a-path")).toBe("/home");
  });


  it("falls back for nullish and non-strings", () => {
    expect(safeInternalPath(null)).toBe("/home");
    expect(safeInternalPath(undefined, "/pricing")).toBe("/pricing");
  });
});
