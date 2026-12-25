import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/marketing/ForgotPasswordForm";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Reset password",
  description: `Reset the password for your ${BRAND_NAME} account.`,
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10 sm:px-6 sm:py-12">
      <ForgotPasswordForm />
    </div>
  );
}
