import type { UserEntitlements } from "@/lib/billing/types";

export type BillingMeResponse = UserEntitlements & {
  username?: string;
  email?: string;
  showIntroExpiryBanner?: boolean;
  betaAccessOpen?: boolean;
  error?: string;
};
