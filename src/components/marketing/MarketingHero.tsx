import { BrandLogo } from "@/components/BrandLogo";
import { JoinBetaButton } from "@/components/marketing/JoinBetaButton";
import { LeagueLogoCarousel } from "@/components/marketing/LeagueLogoCarousel";
import { BRAND_HERO_EYEBROW } from "@/lib/brand";
import { LANDING_HEADLINE, LANDING_SUPPORT } from "@/lib/marketing/copy";
import { ArrowRight, Cpu, Database, Percent, Sparkles } from "lucide-react";
import Link from "next/link";

const PIPELINE_STEPS = [
  { label: "Data", Icon: Database },
  { label: "Prediction Engines", Icon: Cpu },
  { label: "Probability and Fair Odds", Icon: Percent },
  { label: "Value Opportunities", Icon: Sparkles },
] as const;

function HeroPipeline() {
  return (
    <div
      className="mx-auto mt-8 flex max-w-4xl flex-wrap items-center justify-center gap-x-2 gap-y-3 text-xs font-semibold text-slate-500 dark:text-slate-400 sm:mt-9 sm:gap-x-3 sm:text-sm"
      aria-label="Platform flow"
    >
      {PIPELINE_STEPS.map((step, index) => (
        <div key={step.label} className="contents">
          {index > 0 ? (
            <ArrowRight
              className="h-3.5 w-3.5 shrink-0 text-slate-300 dark:text-slate-600 sm:h-4 sm:w-4"
              aria-hidden
            />
          ) : null}
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <step.Icon className="h-3.5 w-3.5 shrink-0 text-primary sm:h-4 sm:w-4" aria-hidden />
            {step.label}
          </span>
        </div>
      ))}
    </div>
  );
}

export function MarketingHero() {
  return (
    <section className="relative min-w-0 max-w-full py-8 sm:py-14">
      <div className="mx-auto max-w-3xl text-center">
        <p className="page-hero-eyebrow text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-cyan-400">
          {BRAND_HERO_EYEBROW}
        </p>
        <div className="mt-6 flex justify-center" aria-hidden="true">
          <BrandLogo size="hero" />
        </div>
        <h1 className="mt-8 text-lg font-bold tracking-tight text-foreground sm:text-2xl lg:text-3xl">
          {LANDING_HEADLINE}
        </h1>
        <HeroPipeline />
        <p className="mx-auto mt-8 max-w-3xl text-sm leading-relaxed text-slate-500 dark:text-slate-400 sm:text-base sm:leading-7">
          {LANDING_SUPPORT}
        </p>
        <div className="mt-7 flex flex-col items-center gap-3.5">
          <JoinBetaButton />
          <p className="text-xs text-slate-400 dark:text-slate-500">
            Join the beta. We email a link to finish setup, then you can open the app.
          </p>
        </div>
      </div>

      <div className="mx-auto mt-12 max-w-3xl sm:mt-14">
        <LeagueLogoCarousel />
      </div>

      <p className="mx-auto mt-10 max-w-3xl px-2 text-center text-[11px] leading-snug text-slate-400 sm:text-xs dark:text-slate-500">
        Estimates for entertainment and research only. Not betting or financial advice. Past results are not indicative of future results. 18+. See{" "}
        <Link
          href="/disclaimer"
          className="underline underline-offset-2 hover:text-slate-500 dark:hover:text-slate-400"
        >
          disclaimer
        </Link>
        .
      </p>
    </section>
  );
}
