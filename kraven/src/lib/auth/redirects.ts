import { publicEnv } from "@/lib/env";

/**
 * Only same-origin paths may be redirect targets, which blocks open redirects
 * like ?next=https://evil.example or //evil.example.
 */
export function safeRedirectPath(next: string | null | undefined, fallback = "/app"): string {
  if (!next) return fallback;
  try {
    const site = new URL(publicEnv.NEXT_PUBLIC_SITE_URL);
    const url = new URL(next, site);
    if (url.origin !== site.origin) return fallback;
    if (!url.pathname.startsWith("/") || url.pathname.startsWith("//")) return fallback;
    return url.pathname + url.search;
  } catch {
    return fallback;
  }
}
