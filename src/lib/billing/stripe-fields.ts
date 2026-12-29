import type Stripe from "stripe";

export function subscriptionPeriodEnd(sub: Stripe.Subscription): number | null {
  const itemEnd = sub.items?.data?.[0]?.current_period_end;
  if (typeof itemEnd === "number") return itemEnd;
  const legacy = (sub as { current_period_end?: number }).current_period_end;
  return typeof legacy === "number" ? legacy : null;
}

export function subscriptionPeriodStart(sub: Stripe.Subscription): number | null {
  const itemStart = sub.items?.data?.[0]?.current_period_start;
  if (typeof itemStart === "number") return itemStart;
  const legacy = (sub as { current_period_start?: number }).current_period_start;
  return typeof legacy === "number" ? legacy : null;
}

export function subscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
  const nested = invoice.parent?.subscription_details?.subscription;
  if (typeof nested === "string" && nested) return nested;
  if (nested && typeof nested === "object" && nested.id) return nested.id;
  const legacy = (
    invoice as Stripe.Invoice & {
      subscription?: string | Stripe.Subscription | null;
    }
  ).subscription;
  if (typeof legacy === "string" && legacy) return legacy;
  if (legacy && typeof legacy === "object" && legacy.id) return legacy.id;
  return null;
}

export function customerIdFrom(
  value: string | { id?: string } | null | undefined
): string | null {
  if (!value) return null;
  if (typeof value === "string") return value;
  return value.id ?? null;
}
