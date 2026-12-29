import { describe, expect, it } from "vitest";
import { getEmailTemplateDefinition } from "@/lib/email/catalog";
import { invoiceNumberForReceipt, receiptPlanName } from "@/lib/email/messages";

describe("payment receipt copy", () => {
  it("puts the invoice number in a title-cased subject", () => {
    expect(getEmailTemplateDefinition("payment-receipt").subject).toBe(
      "Your BeyondxG Payment Receipt - {{{INVOICE_NUMBER}}}"
    );
  });

  it("drops the Stripe quantity prefix from the plan line", () => {
    expect(receiptPlanName("1 × Pulse (at €14.99 / month)")).toBe(
      "Pulse (at €14.99 / month)"
    );
    expect(receiptPlanName("1 x Edge (at €39.99 / month)")).toBe(
      "Edge (at €39.99 / month)"
    );
  });

  it("prefers the Stripe invoice number", () => {
    expect(
      invoiceNumberForReceipt({ number: "P7ZVSB3K-0002", id: "in_123" })
    ).toBe("P7ZVSB3K-0002");
  });
});
