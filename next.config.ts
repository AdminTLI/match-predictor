import type { NextConfig } from "next";
import { createHash } from "crypto";

/**
 * Keep in sync with `buildThemeInitScript()` in src/lib/theme-init-script.ts.
 * Duplicated here so next.config does not import app path aliases (breaks build).
 */
const THEME_INIT_SCRIPT =
  `(function(){try{var k="dynamixg-theme";var leg="match-predictor-theme";var t=localStorage.getItem(k);if(t!=='dark'&&t!=='light'){var o=localStorage.getItem(leg);if(o==='dark'||o==='light'){localStorage.setItem(k,o);t=o;}}var theme=t==='dark'||t==='light'?t:'dark';document.documentElement.dataset.theme=theme;}catch(e){document.documentElement.dataset.theme='dark';}})();`;

const themeInitHash = createHash("sha256").update(THEME_INIT_SCRIPT).digest("base64");

/**
 * Next still injects some inline bootstrap scripts, so script-src keeps
 * 'unsafe-inline' for now. Theme boot is also allowlisted by hash. No
 * 'unsafe-eval'. Tighten further once nonce plumbing lands.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'sha256-${themeInitHash}' https://va.vercel-scripts.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://va.vercel-scripts.com https://vitals.vercel-insights.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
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
};

export default nextConfig;
