import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
// Origin only: a path such as /rest/v1/ in the env value would otherwise narrow the CSP and block Auth calls.
const supabaseUrl = (() => { try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin; } catch { return ""; } })();
const supabaseWs = supabaseUrl.replace(/^http/, "ws");

// Content Security Policy. 'unsafe-inline' for scripts is needed by Next.js
// hydration unless nonces are used; nonce-based CSP is planned for Phase 10
// hardening. 'unsafe-eval' is allowed in development only (React debugging).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseUrl}`,
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseUrl} ${supabaseWs}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
];

const nextConfig: NextConfig = {
  // Cache Components is OFF on purpose: almost every KRAVEN page shows private,
  // per-user, per-branch data, which must never be served from a shared cache.
  // Every authenticated page renders per request.
  cacheComponents: false,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    // /admin is not a secret route. It sends people to /owner, which is guarded
    // like every other private route.
    return [{ source: "/admin/:path*", destination: "/owner", permanent: false }];
  },
};

export default nextConfig;
