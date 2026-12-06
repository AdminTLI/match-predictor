import type { MetadataRoute } from "next";
import { getIndexableMarketingPaths } from "@/lib/marketing/routes";
import { getSiteUrl } from "@/lib/marketing/site";

const HIGH_PRIORITY = new Set(["/", "/features", "/pricing", "/guides", "/tools", "/performance"]);
const WEEKLY = new Set(["/", "/performance", "/guides", "/tools", "/leagues"]);

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSiteUrl();
  const lastModified = new Date();

  return getIndexableMarketingPaths().map((path) => ({
    url: path === "/" ? base : `${base}${path}`,
    lastModified,
    changeFrequency: WEEKLY.has(path) || path.startsWith("/guides/") || path.startsWith("/tools/")
      ? "weekly"
      : "monthly",
    priority: path === "/" ? 1 : HIGH_PRIORITY.has(path) ? 0.9 : path.startsWith("/leagues/") ? 0.7 : 0.8,
  }));
}
