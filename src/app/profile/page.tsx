import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { PageHero } from "@/components/match-predictor/PageHero";
import { ProfileClient } from "@/components/profile/ProfileClient";
import { brandPageTitle } from "@/lib/brand";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: brandPageTitle("Profile"),
  description: "Update your BeyondxG username, email, password, and account details.",
  robots: { index: false, follow: false },
};

export default function ProfilePage() {
  return (
    <PageShell>
      <PageHero
        eyebrow="Account"
        title="Profile"
        description="Change your username, email, password, and the other details on this account."
      />
      <ProfileClient />
    </PageShell>
  );
}
