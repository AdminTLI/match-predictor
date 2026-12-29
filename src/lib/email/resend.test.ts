import { describe, expect, it } from "vitest";
import { renderTemplateHtml } from "@/lib/email/catalog";
import { displayName, fillTemplateVariables, formatEurAmount } from "@/lib/email/resend";
import { escapeHtml } from "@/lib/email/layout";

describe("email helpers", () => {
  it("falls back when a display name is missing", () => {
    expect(displayName("")).toBe("there");
    expect(displayName("  Ada  ")).toBe("Ada");
  });

  it("formats euro amounts from Stripe cents", () => {
    expect(formatEurAmount(100, "eur")).toMatch(/1/);
    expect(formatEurAmount(2999, "eur")).toMatch(/29/);
  });

  it("fills local template variables when a Resend template is missing", () => {
    const html = fillTemplateVariables(
      renderTemplateHtml("subscription-confirmed"),
      {
        USER_NAME: "Ada",
        PLAN_NAME: "Pulse",
        AMOUNT: "€14.99",
        BILLING_INTERVAL: "monthly",
        NEXT_CHARGE: "29 Jan 2027",
      },
      true
    );
    expect(html).toContain("Ada");
    expect(html).toContain("Pulse");
    expect(html).toContain(escapeHtml("€14.99"));
    expect(html).not.toContain("{{{PLAN_NAME}}}");
  });
});
