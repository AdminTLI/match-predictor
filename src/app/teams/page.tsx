import { Suspense } from "react";
import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { TeamsDirectoryClient } from "@/components/glpm/TeamsDirectoryClient";

export const metadata: Metadata = {
  title: "Teams",
};

export default function TeamsDirectoryPage() {
  return (
    <PageShell>
      <Suspense fallback={<p className="type-meta">Loading clubs...</p>}>
        <TeamsDirectoryClient />
      </Suspense>
    </PageShell>
  );
}
