import type { MetadataRoute } from "next";
import {
  gatedRobotsDisallows,
  ROBOTS_ALLOW_PATHS,
} from "@/lib/marketing/robots-rules";
import { getSiteUrl } from "@/lib/marketing/site";

export default function robots(): MetadataRoute.Robots {
  const base = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: [...ROBOTS_ALLOW_PATHS],
        disallow: gatedRobotsDisallows(),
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
