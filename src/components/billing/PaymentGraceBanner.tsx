"use client";

import Link from "next/link";
import { useBillingMe } from "@/components/billing/useBillingMe";

export function PaymentGraceBanner() {
  const { data } = useBillingMe();
  if (!data?.paymentGraceActive) return null;

  const end = data.paymentGraceEndsAt
    ? new Date(data.paymentGraceEndsAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : null;

  return (
    <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-center text-sm text-amber-950 dark:text-amber-100">
      Your renewal payment did not go through. Access continues
      {end ? ` until ${end}` : " for 3 days"}.{" "}
      <Link href="/billing" className="font-bold underline">
        Update your card
      </Link>
    </div>
  );
}
