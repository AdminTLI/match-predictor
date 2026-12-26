import { PageShell } from "@/components/layout/PageShell";
import { UpgradePrompt } from "@/components/billing/UpgradePrompt";

export function FeatureLockedPage({
  title,
  body,
  featureTitle,
}: {
  title: string;
  body: string;
  featureTitle: string;
}) {
  return (
    <PageShell>
      <UpgradePrompt title={featureTitle} body={body} />
      <p className="sr-only">{title}</p>
    </PageShell>
  );
}
