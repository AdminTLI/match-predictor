import { LEAGUE_PAGES } from "@/lib/marketing/leagues";
import { GUIDE_PAGES } from "@/lib/marketing/guides";
import { TOOL_PAGES } from "@/lib/marketing/tools";

export const MARKETING_PATHS = [
  "/",
  "/features",
  "/methodology",
  "/faq",
  "/pricing",
  "/about",
  "/compare",
  "/sources",
  "/performance",
  "/glossary",
  "/guides",
  "/tools",
  "/leagues",
  "/beta",
  "/signup",
  "/login",
  "/terms",
  "/privacy",
  "/disclaimer",
  "/cookies",
] as const;

export type MarketingPath = (typeof MARKETING_PATHS)[number];

export function isMarketingPath(pathname: string): boolean {
  if (MARKETING_PATHS.includes(pathname as MarketingPath)) {
    return true;
  }
  if (
    pathname.startsWith("/guides/") ||
    pathname.startsWith("/tools/") ||
    pathname.startsWith("/leagues/") ||
    pathname.startsWith("/beta")
  ) {
    return true;
  }
  return false;
}

/** Indexable marketing URLs for sitemap (excludes login). */
export function getIndexableMarketingPaths(): string[] {
  const paths = [
    "/",
    "/features",
    "/methodology",
    "/faq",
    "/pricing",
    "/about",
    "/compare",
    "/sources",
    "/performance",
    "/glossary",
    "/guides",
    "/tools",
    "/leagues",
    "/beta",
    "/terms",
    "/privacy",
    "/disclaimer",
    "/cookies",
    ...GUIDE_PAGES.map((guide) => `/guides/${guide.slug}`),
    ...TOOL_PAGES.map((tool) => `/tools/${tool.slug}`),
    ...LEAGUE_PAGES.map((league) => `/leagues/${league.slug}`),
  ];
  return paths;
}

export type AppNavLink =
  | { href: string; label: string; children?: undefined }
  | {
      href?: undefined;
      label: string;
      children: readonly { href: string; label: string }[];
    };

/** Compact top-nav for marketing chrome. */
export const MARKETING_NAV_LINKS: readonly AppNavLink[] = [
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  {
    label: "Research",
    children: [
      { href: "/guides", label: "Guides" },
      { href: "/tools", label: "Tools" },
      { href: "/methodology", label: "Methodology" },
      { href: "/performance", label: "Performance" },
      { href: "/sources", label: "Sources" },
      { href: "/compare", label: "Vs tipsters" },
      { href: "/glossary", label: "Glossary" },
    ],
  },
  {
    label: "Coverage",
    children: [
      { href: "/leagues", label: "All leagues" },
      ...LEAGUE_PAGES.map((league) => ({
        href: `/leagues/${league.slug}`,
        label: league.name,
      })),
    ],
  },
  {
    label: "Company",
    children: [
      { href: "/about", label: "About" },
      { href: "/faq", label: "FAQ" },
    ],
  },
] as const;

export const APP_NAV_LINKS: readonly AppNavLink[] = [
  { href: "/home", label: "Home" },
  { href: "/predict", label: "Predict" },
  { href: "/teams", label: "Teams" },
  { href: "/league", label: "xG" },
  { href: "/value", label: "Value" },
  { href: "/portfolio", label: "Portfolio" },
  {
    label: "Tournaments",
    children: [
      { href: "/nations-league", label: "Nations League 2026/27" },
      { href: "/world-cup", label: "World Cup 2026" },
    ],
  },
] as const;

/** Account pages opened from the settings menu, not the primary nav. */
export const APP_ACCOUNT_LINKS: readonly {
  href: string;
  label: string;
  adminOnly?: boolean;
}[] = [
  { href: "/profile", label: "Profile" },
  { href: "/billing", label: "Billing" },
  { href: "/predictions", label: "History" },
  { href: "/reports", label: "Reports", adminOnly: true },
  { href: "/methodology", label: "Methodology" },
  { href: "/faq", label: "Help" },
] as const;

export type FooterLink = { href: string; label: string; adminOnly?: boolean };

export type FooterColumn = {
  title: string;
  links: readonly FooterLink[];
};

export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    title: "Platform",
    links: [
      { href: "/home", label: "App home" },
      { href: "/predict", label: "Predict" },
      { href: "/teams", label: "Teams" },
      { href: "/league", label: "xG" },
      { href: "/value", label: "Value board" },
      { href: "/portfolio", label: "Portfolio" },
      { href: "/profile", label: "Profile" },
      { href: "/billing", label: "Billing" },
      { href: "/predictions", label: "History" },
      { href: "/reports", label: "Reports", adminOnly: true },
    ],
  },
  {
    title: "Coverage",
    links: [
      { href: "/leagues", label: "All leagues" },
      ...LEAGUE_PAGES.map((league) => ({
        href: `/leagues/${league.slug}`,
        label: league.name,
      })),
    ],
  },
  {
    title: "Research",
    links: [
      { href: "/guides", label: "Guides" },
      { href: "/tools", label: "Tools" },
      { href: "/features", label: "Features" },
      { href: "/methodology", label: "Methodology" },
      { href: "/performance", label: "Performance" },
      { href: "/sources", label: "Sources" },
      { href: "/compare", label: "Vs tipsters" },
      { href: "/glossary", label: "Glossary" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/pricing", label: "Pricing" },
      { href: "/faq", label: "FAQ" },
      { href: "/beta", label: "Join Beta" },
      { href: "/login", label: "Sign in" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms of Use" },
      { href: "/cookies", label: "Cookie notice" },
      { href: "/disclaimer", label: "Disclaimer" },
    ],
  },
] as const;
