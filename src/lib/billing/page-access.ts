import { cache } from "react";
import { getServerSession } from "@/lib/auth/get-server-session";
import { entitlementsForSession } from "@/lib/billing/session-entitlements";
import type { EntitlementFeatures, UserEntitlements } from "@/lib/billing/types";

export const loadPageEntitlements = cache(async (): Promise<UserEntitlements | null> => {
  const session = await getServerSession();
  if (!session) return null;
  return entitlementsForSession(session);
});

export function canUsePageFeature(
  entitlements: UserEntitlements | null,
  feature: keyof EntitlementFeatures
): boolean {
  if (!entitlements) return false;
  if (entitlements.needsPlanSelection || entitlements.needsPayment) return false;
  return Boolean(entitlements.features[feature]);
}
