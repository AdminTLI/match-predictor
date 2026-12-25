import type { Metadata } from "next";
import Link from "next/link";
import {
  applyMarketingUnsubscribe,
  verifyUnsubscribeToken,
} from "@/lib/email/unsubscribe";
import { BRAND_NAME } from "@/lib/brand";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Unsubscribe",
  description: `Stop marketing emails from ${BRAND_NAME}.`,
  robots: { index: false, follow: false },
};

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; token?: string }>;
}) {
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email.trim().toLowerCase() : "";
  const token = typeof params.token === "string" ? params.token.trim() : "";

  let title = "Unsubscribe link missing";
  let body =
    "Open the unsubscribe link from a BeyondxG email, or contact support if you need help.";
  let ok = false;

  if (email && token && verifyUnsubscribeToken(email, token)) {
    const result = await applyMarketingUnsubscribe(email);
    if (result.ok) {
      ok = true;
      title = "You are unsubscribed";
      body =
        "We will stop sending marketing emails to this address. Account emails such as setup links, receipts, and password resets will still be sent when needed.";
    } else {
      title = "Unable to unsubscribe";
      body = result.error;
    }
  } else if (email || token) {
    title = "Unable to unsubscribe";
    body = "This unsubscribe link is invalid. Contact support if you still want to opt out.";
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10 sm:px-6 sm:py-12">
      <div className="glass-surface rounded-[2rem] p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{body}</p>
        <p className="mt-5 text-sm text-muted">
          <Link href={ok ? "/" : "/faq"} className="font-semibold text-primary hover:underline">
            {ok ? "Back to BeyondxG" : "Get help"}
          </Link>
        </p>
      </div>
    </div>
  );
}
