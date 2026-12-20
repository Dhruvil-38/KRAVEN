import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./login-form";
import { Alert } from "@/components/ui/misc";
import { isPlaceholderConfig } from "@/lib/env";
import { getAuthContext } from "@/lib/authz/context";
import { ROLE_LABEL } from "@/lib/authz/constants";
import { safeRedirectPath } from "@/lib/auth/redirects";
import { buttonClass } from "@/components/ui/button";
import { signOut } from "./actions";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const ctx = await getAuthContext();
  if (ctx) {
    // Already signed in: say who, and let them choose. Never jump silently into an admin area.
    const roles = [
      ...(ctx.platformGrants.length > 0 ? ["Platform admin"] : []),
      ...ctx.usableMemberships.map((m) => `${ROLE_LABEL[m.role]} · ${m.branch_name}`),
    ];
    const target = safeRedirectPath(typeof next === "string" ? next : undefined);
    return (
      <>
        <h1 className="text-lg font-semibold">You are already signed in</h1>
        <p className="mt-1 text-sm text-ink-muted">as <span className="font-medium text-ink">{ctx.email}</span></p>
        <ul className="mt-3 space-y-1 text-sm">
          {roles.length > 0 ? roles.map((r) => <li key={r} className="rounded-md bg-canvas px-3 py-1.5">{r}</li>)
            : <li className="rounded-md bg-canvas px-3 py-1.5 text-ink-muted">No active role yet</li>}
        </ul>
        <div className="mt-5 space-y-2">
          <Link href={target} className={buttonClass("primary", "md", "w-full")}>Continue</Link>
          <form action={signOut}>
            <button type="submit" className={buttonClass("secondary", "md", "w-full")}>Sign out and use another account</button>
          </form>
        </div>
        <p className="mt-4 text-xs text-ink-muted">On a shared shop computer, always sign out when you finish.</p>
      </>
    );
  }
  return (
    <>
      <h1 className="text-lg font-semibold">Sign in to KRAVEN</h1>
      <p className="mb-5 mt-1 text-sm text-ink-muted">
        One sign-in for everyone: platform admin, branch owners, cashiers and inventory captains. After you sign in,
        KRAVEN opens the area for your role. Accounts are created by invitation only.
      </p>
      {isPlaceholderConfig && process.env.NODE_ENV !== "production" && (
        <div className="mb-4">
          <Alert tone="danger">
            Setup needed: <code>.env.local</code> still has the template values, so sign-in cannot work. Follow
            docs/02-supabase-setup-guide.md sections 1–2 to connect your Supabase project, then restart{" "}
            <code>npm run dev</code>.
          </Alert>
        </div>
      )}
      {error === "link" && (
        <div className="mb-4"><Alert tone="warn">That link is invalid or has expired. Sign in, or request a new link.</Alert></div>
      )}
      <LoginForm next={typeof next === "string" ? next : undefined} />
      <p className="mt-4 text-center text-sm">
        <Link href="/forgot-password" className="text-brand-700 hover:underline">Forgot password?</Link>
      </p>
    </>
  );
}
