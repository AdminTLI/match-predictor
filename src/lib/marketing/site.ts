import type { Metadata } from "next";
import {
  BRAND_CONTACT_EMAIL,
  BRAND_NAME,
  BRAND_SITE_ORIGIN,
  BRAND_TAGLINE,
  canonicalizePublicOrigin,
  capitalizeTitle,
} from "@/lib/brand";
import {
  LEGAL_ADDRESS_LINE,
  LEGAL_CITY,
  LEGAL_COUNTRY,
  LEGAL_ENTITY_NAME,
  LEGAL_KVK_NUMBER,
} from "@/lib/legal/identity";

/** Canonical site origin for SEO metadata. */
export function getSiteUrl(): string {
  const explicit =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim();
  if (explicit) {
    return canonicalizePublicOrigin(explicit);
  }
  // Production must not silently publish *.vercel.app in sitemap/canonicals.
  if (
    process.env.VERCEL_ENV === "production" ||
    (process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview")
  ) {
    return BRAND_SITE_ORIGIN;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/\/$/, "")}`;
  }
  return "http://localhost:3000";
}

export function absoluteUrl(pathname: string): string {
  const base = getSiteUrl();
  if (!pathname || pathname === "/") return base;
  return `${base}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

type MarketingMetadataInput = {
  title: string;
  description: string;
  path: string;
  index?: boolean;
};

/** Unique title, description, canonical, and Open Graph for indexable marketing pages.
 * `title` is the keyword segment only - layout template and OG/Twitter add `| ${BRAND_NAME}` once.
 * First word is always capitalised. Lead nested pages with the unique query, not a section prefix.
 */
export function buildMarketingMetadata({
  title,
  description,
  path,
  index = true,
}: MarketingMetadataInput): Metadata {
  const url = absoluteUrl(path);
  const normalisedTitle = capitalizeTitle(title);
  const titledOnce = `${normalisedTitle} | ${BRAND_NAME}`;
  return {
    // Root page.js titles do not inherit the layout template, so set the
    // document title absolutely and keep BeyondxG to a single mention.
    title: { absolute: titledOnce },
    description,
    alternates: { canonical: url },
    openGraph: {
      title: titledOnce,
      description,
      url,
      siteName: BRAND_NAME,
      type: "website",
      locale: "en_GB",
    },
    twitter: {
      card: "summary_large_image",
      title: titledOnce,
      description,
    },
    robots: index
      ? { index: true, follow: true }
      : { index: false, follow: false },
  };
}

export function organizationJsonLd() {
  const url = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: BRAND_NAME,
    legalName: LEGAL_ENTITY_NAME,
    url,
    logo: absoluteUrl("/brand/logo.png"),
    email: BRAND_CONTACT_EMAIL,
    description: BRAND_TAGLINE,
    address: {
      "@type": "PostalAddress",
      addressLocality: LEGAL_CITY,
      addressCountry: "NL",
      streetAddress: LEGAL_ADDRESS_LINE,
    },
    identifier: {
      "@type": "PropertyValue",
      name: "KvK",
      value: LEGAL_KVK_NUMBER,
    },
    areaServed: LEGAL_COUNTRY,
  };
}

export function softwareApplicationJsonLd() {
  const url = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: BRAND_NAME,
    applicationCategory: "SportsApplication",
    operatingSystem: "Web",
    url,
    description: BRAND_TAGLINE,
    offers: {
      "@type": "Offer",
      priceCurrency: "EUR",
      price: "0",
      description: "Free for approved beta testers. After beta, a 14-day Oracle trial, then Pulse, Edge, or Oracle.",
    },
  };
}

export function websiteJsonLd() {
  const url = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: BRAND_NAME,
    url,
    description: BRAND_TAGLINE,
    publisher: {
      "@type": "Organization",
      name: BRAND_NAME,
      url,
    },
  };
}

export type BreadcrumbItem = {
  name: string;
  path: string;
};

export function breadcrumbListJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function articleJsonLd(input: {
  headline: string;
  description: string;
  path: string;
  dateModified?: string;
}) {
  const url = absoluteUrl(input.path);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.headline,
    description: input.description,
    mainEntityOfPage: url,
    url,
    author: {
      "@type": "Organization",
      name: BRAND_NAME,
      url: getSiteUrl(),
    },
    publisher: {
      "@type": "Organization",
      name: BRAND_NAME,
      url: getSiteUrl(),
    },
    dateModified: input.dateModified ?? new Date().toISOString().slice(0, 10),
  };
}

export function faqPageJsonLd(faqs: { q: string; plain: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.plain,
      },
    })),
  };
}

export function howToJsonLd(input: {
  name: string;
  description: string;
  steps: { name: string; text: string }[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: input.name,
    description: input.description,
    step: input.steps.map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      name: step.name,
      text: step.text,
    })),
  };
}

export function definedTermSetJsonLd(input: {
  name: string;
  description: string;
  path: string;
  terms: { name: string; description: string }[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "DefinedTermSet",
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.path),
    hasDefinedTerm: input.terms.map((term) => ({
      "@type": "DefinedTerm",
      name: term.name,
      description: term.description,
      inDefinedTermSet: absoluteUrl(input.path),
    })),
  };
}
