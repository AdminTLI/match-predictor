# SEO measurement checklist (DynamixG marketing site)

Operational follow-up after shipping the marketing SEO surface. Predictions stay gated; public ranking pages are marketing, guides, tools, leagues, glossary, and performance only.

## 1. Confirm the production origin

1. In Vercel Production, set `NEXT_PUBLIC_SITE_URL` to the stable host (for example `https://dynamixg.vercel.app`).
2. Open `/robots.txt` and `/sitemap.xml` on production and confirm absolute URLs use that host.
3. Spot-check a guide and a tool page for matching `canonical` and Open Graph URLs.

## 2. Google Search Console

1. Add/verify the production URL-prefix property for the same origin as `NEXT_PUBLIC_SITE_URL`.
2. Submit `https://<production-host>/sitemap.xml` in the Sitemaps report.
3. Use URL Inspection on `/`, `/guides/fair-odds`, `/tools/poisson-xg`, `/performance`, and `/faq`.
4. Confirm login-gated app routes are not being indexed (they should redirect unauthenticated users and remain disallowed / noindexed where intended).

## 3. Rich Results Test

Validate JSON-LD that matches visible content:

- `/faq` - FAQPage
- `/guides/fair-odds` - Article + FAQPage + HowTo + BreadcrumbList
- `/glossary` - DefinedTermSet
- Sitewide Organization / SoftwareApplication / WebSite from the root layout

Fix any “content not visible” or missing required property warnings before expecting rich result eligibility. Google does not guarantee rich results even when markup is valid.

## 4. Iteration loop

1. Watch Search Console Performance for impressions/CTR on rewritten titles.
2. Improve meta descriptions first where impressions are high and CTR is low.
3. Expand FAQ answers from real queries that appear in Search Console.
4. Do not chase Core Web Vitals as a separate project unless GSC flags page-experience issues on marketing URLs.

## 5. What not to do

- Do not publish public match tip URLs or “predictions today” pages under this plan.
- Do not copy competitor article wording; keep DynamixG-original research framing.
- Do not remove research disclaimers from guides or calculators.
