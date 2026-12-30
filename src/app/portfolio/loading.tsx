import { PageShell } from "@/components/layout/PageShell";
import { PortfolioHero } from "@/components/portfolio/PortfolioHero";
import { PortfolioSkeleton } from "@/components/portfolio/PortfolioSkeleton";

export default function PortfolioLoading() {
  return (
    <PageShell>
      <PortfolioHero />
      <PortfolioSkeleton />
    </PageShell>
  );
}
