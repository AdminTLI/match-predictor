import type { Metadata } from "next";
import Link from "next/link";
import { CompleteRegistrationForm } from "@/components/marketing/CompleteRegistrationForm";
import { DisclaimerBanner } from "@/components/marketing/DisclaimerBanner";
import {
  findApplicationByToken,
  isCompletionTokenExpired,
  lookupAccountByEmail,
  suggestedUsernameFromPreferredName,
} from "@/lib/auth/beta-completion";
import { BRAND_NAME } from "@/lib/brand";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Complete registration",
  description: `Finish creating your ${BRAND_NAME} beta account.`,
  robots: { index: false, follow: false },
};

export default async function BetaCompletePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token.trim() : "";
  const application = token ? await findApplicationByToken(token) : null;
  const existingAccount = application ? await lookupAccountByEmail(application.email) : null;

  let error: string | null = null;
  if (!token) {
    error = "This completion link is missing. Open the link from your email, or submit the beta form again.";
  } else if (!application) {
    error = "This completion link is invalid or has already been used.";
  } else if (application.status === "completed" || application.beta_access_id || existingAccount) {
    error = "This account is already created. Sign in to continue.";
  } else if (application.status === "declined" || application.status === "withdrawn") {
    error = "This beta request is no longer open.";
  } else if (isCompletionTokenExpired(application.completion_token_expires_at)) {
    error = "This completion link has expired. Submit the beta form again to get a new email.";
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-12">
      {error || !application ? (
        <div className="glass-surface rounded-2xl p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-foreground">Unable to complete registration</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{error}</p>
          <p className="mt-5 text-sm text-muted">
            <Link href="/beta" className="font-semibold text-primary hover:underline">
              Back to Join Beta
            </Link>
            {" · "}
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      ) : (
        <CompleteRegistrationForm
          token={token}
          email={application.email}
          defaultUsername={suggestedUsernameFromPreferredName(application.preferred_name)}
          defaultCountry={application.country ?? ""}
        />
      )}
      <DisclaimerBanner />
    </div>
  );
}
