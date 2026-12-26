import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/marketing/site";

export default function robots(): MetadataRoute.Robots {
  const base = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/home",
          "/predict",
          "/league",
          "/predictions",
          "/reports",
          "/world-cup",
          "/nations-league",
          "/value",
          "/portfolio",
          "/billing",
          "/profile",
          "/admin",
          "/api/",
        ],
      },
      {
        userAgent: [
          "GPTBot",
          "ChatGPT-User",
          "Google-Extended",
          "CCBot",
          "anthropic-ai",
          "ClaudeBot",
          "Bytespider",
          "Amazonbot",
          "meta-externalagent",
          "PerplexityBot",
          "Applebot-Extended",
        ],
        disallow: ["/"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
