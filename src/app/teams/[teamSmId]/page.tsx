import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { TeamIdentityClient } from "@/components/glpm/TeamIdentityClient";

export const metadata: Metadata = {
  title: "Team Identity",
};

export default async function TeamIdentityPage({
  params,
}: {
  params: Promise<{ teamSmId: string }>;
}) {
  const { teamSmId } = await params;
  const id = Number(teamSmId);
  return (
    <PageShell>
      {Number.isFinite(id) ? (
        <TeamIdentityClient teamSmId={id} />
      ) : (
        <p className="text-sm">Invalid team.</p>
      )}
    </PageShell>
  );
}
