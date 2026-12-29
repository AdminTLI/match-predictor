import { NextResponse } from "next/server";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import type { EntitlementFeatures } from "@/lib/billing/types";

export async function requireBillingFeature(
  userId: string,
  role: string,
  feature: keyof EntitlementFeatures
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const entitlements = await getUserEntitlements(userId, { role });
  if (!entitlements) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unable to resolve entitlements." },
        { status: 503 }
      ),
    };
  }
  if (entitlements.needsPayment) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Update your payment method to continue.", code: "needs_payment" },
        { status: 402 }
      ),
    };
  }
  if (entitlements.needsPlanSelection) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Choose a plan to continue.", code: "needs_plan_selection" },
        { status: 402 }
      ),
    };
  }
  if (!entitlements.features[feature]) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Upgrade required for this feature.", code: "upgrade_required" },
        { status: 403 }
      ),
    };
  }
  return { ok: true };
}
