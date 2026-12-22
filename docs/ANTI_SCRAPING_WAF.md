# Vercel WAF staging for BeyondxG

These rules are production firewall config. Stage them in log mode, review hits, then enforce. Do not auto-publish from application deploys.

Project must be linked (`vercel link`).

## Suggested order

1. Keep automatic DDoS mitigation on.
2. Enable Bot Protection and AI Bots managed rulesets in log mode.
3. Add a custom rate-limit rule for `/api/*` by IP.
4. Challenge or deny empty and known scraper user-agents on product paths (`/home`, `/value`, `/predict`, `/league`, `/api/`).
5. Leave verified search bots able to reach marketing pages (`/`, `/pricing`, `/guides`, `/faq`, `/leagues`).
6. After a quiet log window, switch managed rules and custom rules from log to enforce.

## CLI sketch

```bash
vercel firewall overview
vercel firewall rules add "API IP rate limit" \
  --condition '{"type":"path","op":"pre","value":"/api/"}' \
  --action rate_limit \
  --rate-limit-window 60 \
  --rate-limit-requests 120 \
  --rate-limit-keys ip \
  --rate-limit-action deny \
  --yes
vercel firewall diff
# Publish only after reviewing log hits in the dashboard.
```

Exact flags can change. Confirm against `vercel firewall rules add --help` and the Vercel Firewall docs before publishing.

## What the app already does

- Login-gated product pages and APIs
- 2-device revocable sessions
- Durable per-user and per-IP quotas
- Server-side plan redaction on the value board
- robots.txt courtesy blocks for product paths and known AI crawlers

WAF is an outer layer. It does not replace session, entitlement, or payload checks.
