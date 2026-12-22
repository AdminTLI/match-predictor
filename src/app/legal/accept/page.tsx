import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LegalAcceptForm } from "@/components/legal/LegalAcceptForm";
import { getServerSession } from "@/lib/auth/get-server-session";
import { safeInternalPath } from "@/lib/auth/safe-internal-path";
import { BRAND_NAME } from "@/lib/brand";
import { sessionHasCurrentTerms } from "@/lib/legal/versions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Accept Terms",
  description: `Accept the current ${BRAND_NAME} Terms of Use before using the Service.`,
  robots: { index: false, follow: false },
};

export default async function LegalAcceptPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const session = await getServerSession();
  if (!session) {
    redirect("/login?next=/legal/accept");
  }

  const params = await searchParams;
  const nextPath = safeInternalPath(params.next ?? null, "/home");
  if (sessionHasCurrentTerms(session.tv)) {
    redirect(nextPath);
  }

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-12 sm:px-6">
      <p className="page-hero-eyebrow text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-cyan-400">
        Account
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">Accept the Terms</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Signing in is not enough. You must review and agree to the current Terms before using{" "}
        {BRAND_NAME}.
      </p>
      <LegalAcceptForm nextPath={nextPath} />
    </div>
  );
}
