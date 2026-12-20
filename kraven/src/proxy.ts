import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Proxy (formerly "middleware"). It does exactly three things:
 *   1. refreshes the Supabase session cookie,
 *   2. redirects signed-out visitors away from private areas (401 for APIs),
 *   3. marks private responses `no-store` so no cache shares them.
 *
 * It is NOT the security boundary: every page, Server Action, Route Handler
 * and database query checks authorization again on its own.
 */
const PRIVATE_PREFIXES = [
  "/app", "/platform", "/owner", "/admin", "/branches", "/pos", "/cashier", "/captain",
  "/inventory", "/receiving", "/reports", "/settings", "/select-branch", "/account", "/mfa",
];
const PUBLIC_API = ["/api/health"];

function isPrivate(pathname: string) {
  if (pathname.startsWith("/api/")) return !PUBLIC_API.includes(pathname);
  return PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
          for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
        },
      },
    },
  );

  // Verifies the JWT signature and refreshes an expiring session.
  const { data } = await supabase.auth.getClaims();
  const signedIn = !!data?.claims?.sub;
  const { pathname, search } = request.nextUrl;

  if (isPrivate(pathname)) {
    if (!signedIn) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
      }
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = `?next=${encodeURIComponent(pathname + search)}`;
      return NextResponse.redirect(url);
    }
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
  }
  if (signedIn) response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export const config = {
  matcher: [
    // Everything except static assets and image optimisation.
    "/((?!_next/static|_next/image|favicon.ico|brand/|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
