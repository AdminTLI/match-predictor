import { describe, expect, it } from "vitest";
import {
  EMAIL_TEMPLATE_DEFINITIONS,
  renderTemplateHtml,
  renderTemplateText,
} from "@/lib/email/catalog";

describe("email template catalog", () => {
  it("covers the account journey templates", () => {
    expect(EMAIL_TEMPLATE_DEFINITIONS.map((item) => item.alias)).toEqual([
      "complete-registration",
      "welcome",
      "waitlist-confirmation",
      "beta-confirmation",
      "account-exists",
      "password-reset",
      "password-changed",
      "payment-receipt",
      "payment-failed",
      "subscription-confirmed",
      "trial-ending",
      "annual-renewal",
      "payment-due",
      "cancellation-confirmed",
      "save-offer-accepted",
      "confirm-email-change",
    ]);
  });

  it("uses Resend triple-brace variables and required links", () => {
    for (const template of EMAIL_TEMPLATE_DEFINITIONS) {
      const html = renderTemplateHtml(template.alias);
      const text = renderTemplateText(template.alias);
      const haystack = `${template.subject}\n${html}\n${text}`;

      expect(html).toContain('lang="en"');
      expect(html).toContain("https://www.instagram.com/beyond.xg/");
      expect(html).toContain("https://www.beyondxg.com/brand/logo-white.png");
      expect(haystack).not.toMatch(/—|–/);
      expect(haystack).not.toContain("-->");
      expect(html).not.toMatch(/(?<!\{)\{\{[A-Z0-9_]+\}\}(?!\})/);

      for (const variable of template.variables) {
        expect(haystack).toContain(`{{{${variable.key}}}}`);
      }
    }
  });

  it("puts unsubscribe on marketing-adjacent waitlist mail", () => {
    const html = renderTemplateHtml("waitlist-confirmation");
    expect(html).toContain("{{{PREFERENCES_URL}}}");
    expect(html.toLowerCase()).toContain("unsubscribe");
  });
});
