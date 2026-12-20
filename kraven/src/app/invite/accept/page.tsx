import type { Metadata } from "next";
import Link from "next/link";
import { MinimalHeader } from "@/components/shell/minimal-header";
import { HeaderSignOut } from "@/components/shell/header-sign-out";
import { getAuthContext } from "@/lib/authz/context";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABEL, type Role } from "@/lib/authz/constants";
import { Alert } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";
import { AcceptForm } from "./accept-form";
import { CreateAccountForm } from "./create-account-form";

export const metadata: Metadata = { title: "Accept invitation", robots: { index: false } };

type Preview = { email: string; role: Role; branch_name: string; expires_at: string };

export default async function AcceptInvitationPage({ searchParams }: PageProps<"/invite/accept">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" && /^[0-9a-f]{64}$/.test(sp.token) ? sp.token : null;
  const isNewAccount = sp.new === "1";
  const ctx = await getAuthContext();
  const here = token ? `/invite/accept?token=${token}` : "/invite/accept";

  let invite: Preview | null = null;
  if (token) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("invitation_preview", { p_token: token });
    invite = (Array.isArray(data) ? data[0] : null) ?? null;
  }
  const emailMatches = !!ctx && !!invite && ctx.email?.toLowerCase() === invite.email.toLowerCase();

  return (
    <>
      <MinimalHeader section="Accept invitation" actions={<HeaderSignOut />} />
      <main id="main" className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center">
        <div className="w-full max-w-sm">
          <div className="kv-enter space-y-4 rounded-lg border border-line bg-surface p-6 shadow-sm">
            <h1 className="text-lg font-semibold">Join KRAVEN</h1>
            {!token || !invite ? (
              <Alert>This invitation link is invalid, expired or already used. Ask the person who invited you for a new link.</Alert>
            ) : (
              <>
                <div className="rounded-md bg-canvas p-3 text-sm">
                  <p>You are invited as <span className="font-semibold text-ink">{ROLE_LABEL[invite.role]}</span></p>
                  <p>at <span className="font-semibold text-ink">{invite.branch_name}</span></p>
                  <p className="mt-1 text-xs text-ink-muted">for {invite.email}</p>
                </div>
                {!ctx ? (
                  <>
                    <p className="text-sm font-medium">New to KRAVEN? Create your password:</p>
                    <CreateAccountForm token={token} />
                    <div className="border-t border-line pt-3 text-center text-sm text-ink-muted">
                      Already have a KRAVEN login for {invite.email}?{" "}
                      <Link href={`/login?next=${encodeURIComponent(here)}`} className="text-brand-700 hover:underline">Sign in to accept</Link>
                    </div>
                  </>
                ) : emailMatches ? (
                  <AcceptForm token={token} isNewAccount={isNewAccount} />
                ) : (
                  <Alert tone="warn" title="Different account">
                    You are signed in as {ctx.email}, but this invitation is for {invite.email}. Sign out (top right), then open this link again.
                  </Alert>
                )}
              </>
            )}
            {!token && <Link href="/" className={buttonClass("secondary", "md", "w-full")}>Go to the website</Link>}
          </div>
        </div>
      </main>
    </>
  );
}
