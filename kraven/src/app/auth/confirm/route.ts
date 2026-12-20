import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/auth/redirects";

const ALLOWED: EmailOtpType[] = ["invite", "recovery", "email", "email_change"];

/**
 * Landing point for email links (invitation, password recovery, email
 * confirmation). Supabase email templates must point here; see
 * docs/02-supabase-setup-guide.md. It exchanges the one-time token_hash for a
 * session and then redirects ONLY to a same-origin path.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const fallback = type === "recovery" ? "/reset-password" : "/app";
  const next = safeRedirectPath(searchParams.get("next"), fallback);

  if (tokenHash && type && ALLOWED.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      const target = new URL(next, origin);
      // An "invite" link always belongs to a brand-new account, so the
      // acceptance page should ask them to create a password. (The email
      // template cannot pass "&new=1" through the redirect URL reliably.)
      if (type === "invite" && target.pathname === "/invite/accept") target.searchParams.set("new", "1");
      const res = NextResponse.redirect(target);
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    }
  }
  return NextResponse.redirect(new URL("/login?error=link", origin));
}
