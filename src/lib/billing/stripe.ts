import Stripe from "stripe";
import { assertStripeConfigured, getStripeSecretKey } from "@/lib/billing/config";

let cached: Stripe | null = null;

export function tryGetStripe(): Stripe | null {
  const key = getStripeSecretKey();
  if (!key) return null;
  if (!cached) {
    cached = new Stripe(key);
  }
  return cached;
}

export function getStripe(): Stripe {
  const { secretKey } = assertStripeConfigured();
  if (!cached) {
    cached = new Stripe(secretKey);
  }
  return cached;
}
