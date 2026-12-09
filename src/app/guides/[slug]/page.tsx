import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideArticle } from "@/components/marketing/GuideArticle";
import { GUIDE_PAGES, getGuideBySlug } from "@/lib/marketing/guides";
import { buildMarketingMetadata } from "@/lib/marketing/site";

export const revalidate = 3600;

export function generateStaticParams() {
  return GUIDE_PAGES.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) return {};
  return buildMarketingMetadata({
    title: `Guides - ${guide.title}`,
    description: guide.description,
    path: `/guides/${guide.slug}`,
  });
}

export default async function GuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) notFound();
  return <GuideArticle guide={guide} />;
}
