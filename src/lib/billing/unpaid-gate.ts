import type { UserEntitlements } from "@/lib/billing/types";

export function unpaidProductApiDenial(
  entitlements: Pick<UserEntitlements, "needsPlanSelection" | "needsPayment" | "effectiveTier">
): { status: 402; error: string; code: string } | null {
  if (entitlements.needsPayment) {
    return {
      status: 402,
      error: "Update your payment method to continue.",
      code: "needs_payment",
    };
  }
  if (entitlements.needsPlanSelection) {
    return {
      status: 402,
      error: "Choose a plan to continue.",
      code: "needs_plan_selection",
    };
  }
  return null;
}
