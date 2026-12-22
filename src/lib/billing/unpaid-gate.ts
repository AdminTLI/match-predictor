import type { UserEntitlements } from "@/lib/billing/types";

export function unpaidProductApiDenial(
  entitlements: Pick<UserEntitlements, "needsPlanSelection" | "effectiveTier">
): { status: 402; error: string; code: string } | null {
  if (entitlements.needsPlanSelection) {
    return {
      status: 402,
      error: "Choose a plan to continue.",
      code: "needs_plan_selection",
    };
  }
  return null;
}
