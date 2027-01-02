import type { NextConfig } from "next";

/**
 * Do not put script hashes/nonces next to 'unsafe-inline'.
 * In CSP3, a hash or nonce makes browsers ignore 'unsafe-inline', which
 * blocks Next.js inline flight bootstrap scripts and leaves Suspense
 * fallbacks (e.g. login form) hanging forever.
 *
 * Theme boot and Next flight scripts rely on 'unsafe-inline' until
 * nonce plumbing lands. Keep 'unsafe-eval' out of production; React
 * needs it in development for debug callstack reconstruction.
 */
const isDev = process.env.NODE_ENV === "development";

const contentSecurityPolicy = [
  "default-src 'self'",
  [
    "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://www.googletagmanager.com https://*.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com",
    isDev ? "'unsafe-eval'" : null,
  ]
    .filter(Boolean)
    .join(" "),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com https://checkout.stripe.com https://api.stripe.com https://billing.stripe.com https://www.googletagmanager.com https://*.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://www.google.com https://stats.g.doubleclick.net",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
  "frame-src https://challenges.cloudflare.com https://js.stripe.com https://hooks.stripe.com https://www.googletagmanager.com",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
];

const nextConfig: NextConfig = {
  // Repo root has a wrapper package.json; keep Turbopack scoped to this app.
  turbopack: {
    root: import.meta.dirname,
  },
  outputFileTracingExcludes: {
    "*": [
      "./data/world-cup-2026/WC-Opta-Results/**",
      "./data/world-cup-2026/WC-Opta-Player-Stats/**",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/signup",
        destination: "/beta",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
