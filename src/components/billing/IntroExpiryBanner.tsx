"use client";

import Link from "next/link";
import { useBillingMe } from "@/components/billing/useBillingMe";
import { PRICING_PLANS } from "@/lib/marketing/pricing";

export function IntroExpiryBanner() {
  const { data } = useBillingMe();
  if (!data?.showIntroExpiryBanner || !data.introEndsAt) return null;

  const end = new Date(data.introEndsAt).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const prices = PRICING_PLANS.map((p) => `${p.name} ${p.priceLabel}/mo`).join(
    " · "
  );

  return (
    <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-center text-sm text-amber-950 dark:text-amber-100">
      Free trial ends on {end}. After that you must choose a plan ({prices}).{" "}
      <Link href="/billing#plans" className="font-bold underline">
        Review plans
      </Link>
    </div>
  );
}
