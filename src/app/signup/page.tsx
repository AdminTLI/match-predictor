import type { Metadata } from "next";
import { SignupForm } from "@/components/marketing/SignupForm";
import { DisclaimerBanner } from "@/components/marketing/DisclaimerBanner";
import { BRAND_NAME } from "@/lib/brand";
import { getPricingPlan } from "@/lib/marketing/pricing";

export const metadata: Metadata = {
  title: "Create account",
  description: `Create a ${BRAND_NAME} account, choose Pulse, Edge, or Oracle, and sign in right away.`,
  alternates: { canonical: "/signup" },
  robots: { index: false, follow: false },
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; billing?: string }>;
}) {
  const params = await searchParams;
  const plan = getPricingPlan(params.plan)?.id ?? null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-12">
      <SignupForm defaultPlan={plan} />
      <DisclaimerBanner />
    </div>
  );
}
