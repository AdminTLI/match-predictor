import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/marketing/ResetPasswordForm";
import { findResetRecord, isResetTokenExpired } from "@/lib/auth/password-reset";
import { BRAND_NAME } from "@/lib/brand";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Choose a new password",
  description: `Choose a new password for your ${BRAND_NAME} account.`,
  robots: { index: false, follow: false },
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token.trim() : "";
  const record = token ? await findResetRecord(token) : null;

  let error: string | null = null;
  if (!token) {
    error = "This reset link is missing. Request a new one from the sign-in page.";
  } else if (!record || record.used_at) {
    error = "This reset link is invalid or has already been used.";
  } else if (isResetTokenExpired(record.expires_at)) {
    error = "This reset link has expired. Request a new one.";
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10 sm:px-6 sm:py-12">
      {error ? (
        <div className="glass-surface rounded-[2rem] p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-foreground">Unable to reset password</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{error}</p>
          <p className="mt-5 text-sm text-muted">
            <Link href="/forgot-password" className="font-semibold text-primary hover:underline">
              Request a new link
            </Link>
            {" · "}
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      ) : (
        <ResetPasswordForm token={token} />
      )}
    </div>
  );
}
