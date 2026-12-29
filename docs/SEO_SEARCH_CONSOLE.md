# SEO measurement checklist (BeyondxG marketing site)

Operational follow-up after shipping the marketing SEO surface. Predictions stay gated; public ranking pages are marketing, guides, tools, leagues, glossary, and performance only.

Canonical production origin: **`https://www.beyondxg.com`**. Apex `https://beyondxg.com` permanently redirects there.

## Title rule

- Document and social titles mention **BeyondxG at most once**.
- Page `metadata.title` strings are keyword segments only (no brand).
- Root layout template appends `| BeyondxG` once; `buildMarketingMetadata` does the same for Open Graph / Twitter titles.

## 1. Confirm the production origin

1. Attach `beyondxg.com` (and `www` if used) to the Vercel project and set DNS.
2. In Vercel Production, set `NEXT_PUBLIC_SITE_URL=https://www.beyondxg.com` (and `APP_ORIGIN` if used by request guards).
3. Keep `www` as the host that returns 200, and redirect apex `beyondxg.com` → `www`.
4. Redirect `dynamixg.vercel.app` → `https://www.beyondxg.com` so equity consolidates.
5. Open `/robots.txt` and `/sitemap.xml` on production and confirm absolute URLs use `https://www.beyondxg.com`.
6. Spot-check a guide and a tool page for matching `canonical` and Open Graph URLs.
7. Confirm `/opengraph-image`, `/twitter-image`, `/icon`, and `/.well-known/security.txt` return 200 without login.

## 2. Google Search Console

1. Prefer a Domain property for `beyondxg.com` so apex and `www` stay in one report. A URL-prefix property should use `https://www.beyondxg.com`.
2. Submit `https://www.beyondxg.com/sitemap.xml` in the Sitemaps report.
3. Use URL Inspection on `/`, `/guides/fair-odds`, `/tools/poisson-xg`, `/performance`, `/leagues`, and `/faq`.
4. Confirm login-gated app routes are not being indexed (they should redirect unauthenticated users and remain disallowed / noindexed where intended).
5. After deploying host or robots changes, validate the fixes in Search Console and request indexing for the marketing URLs that should rank.

## 3. Rich Results Test

Validate JSON-LD that matches visible content:

- `/faq` - FAQPage
- `/guides/fair-odds` - Article + FAQPage + HowTo + BreadcrumbList
- `/glossary` - DefinedTermSet
- Sitewide Organization / SoftwareApplication / WebSite from the root layout
- Nested hubs (`/guides`, `/tools`, `/leagues` and their children) - BreadcrumbList

Fix any “content not visible” or missing required property warnings before expecting rich result eligibility. Google does not guarantee rich results even when markup is valid.

## 4. Iteration loop

1. Watch Search Console Performance for impressions/CTR on rewritten titles.
2. Improve meta descriptions first where impressions are high and CTR is low.
3. Expand FAQ answers from real queries that appear in Search Console.
4. Keep the homepage document title branded. The root `page.tsx` title does not inherit the layout `%s | BeyondxG` template.
5. Do not chase Core Web Vitals as a separate project unless GSC flags page-experience issues on marketing URLs.

## 5. What not to do

- Do not publish public match tip URLs or “predictions today” pages under this plan.
- Do not copy competitor article wording; keep BeyondxG-original research framing.
- Do not remove research disclaimers from guides or calculators.
- Do not put BeyondxG twice in a tab title (keyword segment + template).
