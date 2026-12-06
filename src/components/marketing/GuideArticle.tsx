import Link from "next/link";
import { JsonLd } from "@/components/marketing/JsonLd";
import { MarketingBreadcrumbs } from "@/components/marketing/MarketingBreadcrumbs";
import { ResearchDisclaimer } from "@/components/marketing/ResearchDisclaimer";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import type { GuidePage } from "@/lib/marketing/guides";
import { getGuideBySlug } from "@/lib/marketing/guides";
import { getToolBySlug } from "@/lib/marketing/tools";
import {
  articleJsonLd,
  breadcrumbListJsonLd,
  faqPageJsonLd,
  howToJsonLd,
} from "@/lib/marketing/site";

export function GuideArticle({ guide }: { guide: GuidePage }) {
  const crumbs = [
    { href: "/", label: "Home" },
    { href: "/guides", label: "Guides" },
    { href: `/guides/${guide.slug}`, label: guide.title },
  ];

  const schema: Record<string, unknown>[] = [
    breadcrumbListJsonLd(
      crumbs.map((c) => ({ name: c.label, path: c.href }))
    ),
    articleJsonLd({
      headline: guide.h1,
      description: guide.description,
      path: `/guides/${guide.slug}`,
    }),
    faqPageJsonLd(guide.faqs),
  ];

  if (guide.howTo) {
    schema.push(howToJsonLd(guide.howTo));
  }

  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
      <JsonLd data={schema} />
      <MarketingBreadcrumbs items={crumbs} />
      <div className="mt-6">
        <SectionHeading
          eyebrow="Guide"
          title={guide.h1}
          description={guide.summary}
          level="h1"
        />
      </div>

      <ResearchDisclaimer className="mt-8" />

      <div className="mt-10 space-y-10">
        {guide.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="text-xl font-bold text-foreground sm:text-2xl">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p
                key={paragraph.slice(0, 48)}
                className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base"
              >
                {paragraph}
              </p>
            ))}
            {section.bullets?.length ? (
              <ul className="mt-4 space-y-2">
                {section.bullets.map((bullet) => (
                  <li
                    key={bullet}
                    className="flex gap-3 text-sm text-slate-700 dark:text-slate-300"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>

      {guide.howTo ? (
        <section className="mt-12 rounded-2xl border border-glass-border bg-surface/40 p-5 sm:p-6">
          <h2 className="text-xl font-bold text-foreground">{guide.howTo.name}</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {guide.howTo.description}
          </p>
          <ol className="mt-6 space-y-4">
            {guide.howTo.steps.map((step, index) => (
              <li key={step.name} className="border-l-2 border-primary/40 pl-4">
                <p className="text-xs font-bold uppercase tracking-widest text-primary">
                  Step {index + 1}
                </p>
                <h3 className="mt-1 text-base font-bold text-foreground">{step.name}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {step.text}
                </p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="mt-12">
        <h2 className="text-xl font-bold text-foreground">FAQ</h2>
        <div className="mt-4 space-y-3">
          {guide.faqs.map((faq) => (
            <details key={faq.q} className="glass-surface rounded-2xl p-4">
              <summary className="cursor-pointer list-none text-sm font-bold text-foreground">
                {faq.q}
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {faq.plain}
              </p>
            </details>
          ))}
        </div>
      </section>

      <section className="mt-12 border-t border-glass-border pt-8">
        <h2 className="text-lg font-bold text-foreground">Continue researching</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          {guide.relatedTools.map((slug) => {
            const tool = getToolBySlug(slug);
            if (!tool) return null;
            return (
              <Link
                key={slug}
                href={`/tools/${slug}`}
                className="rounded-full border border-glass-border bg-surface px-4 py-2 text-sm font-semibold"
              >
                {tool.title}
              </Link>
            );
          })}
          {guide.relatedGuides.map((slug) => {
            const related = getGuideBySlug(slug);
            if (!related) return null;
            return (
              <Link
                key={slug}
                href={`/guides/${slug}`}
                className="rounded-full border border-glass-border bg-surface px-4 py-2 text-sm font-semibold"
              >
                {related.title}
              </Link>
            );
          })}
          <Link
            href="/methodology"
            className="rounded-full border border-glass-border bg-surface px-4 py-2 text-sm font-semibold"
          >
            Methodology
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-slate-950 px-4 py-2 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
          >
            Request beta access
          </Link>
        </div>
      </section>
    </article>
  );
}
