import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { PageShell } from "@/components/layout/PageShell";
import { requireAdminSession } from "@/lib/auth/get-server-session";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireAdminSession();
  if (!session) {
    redirect("/home");
  }

  return (
    <PageShell>
      <section className="space-y-4 pb-6">
        <p className="page-hero-eyebrow type-meta font-bold uppercase text-indigo-600 dark:text-cyan-400">
          Internal
        </p>
        <h1 className="text-lg font-bold tracking-tight text-foreground sm:text-2xl">
          Admin
        </h1>
        <p className="type-body-muted max-w-3xl">
          Platform ops, qualifying-ledger performance, and availability overrides for owners.
        </p>
        <AdminTabs />
      </section>
      {children}
    </PageShell>
  );
}
