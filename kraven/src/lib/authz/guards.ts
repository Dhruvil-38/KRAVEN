import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthContext, hasCapability, type AuthContext, type Membership } from "./context";
import { ACTIVE_BRANCH_COOKIE, type Capability, type Role } from "./constants";

/**
 * Page/layout guards. Each one runs on the server for every request and
 * re-reads authorization from the database. The proxy is never trusted for
 * authorization, and neither are links that happen to be hidden.
 *
 * Server Actions and Route Handlers must call the matching guard themselves
 * (see actionGuards.ts). A protected page does not make its actions safe.
 */

function safeNext(path: string | undefined): string {
  return path && path.startsWith("/") && !path.startsWith("//") ? path : "/app";
}

export async function requireUser(nextPath?: string): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) redirect(`/login?next=${encodeURIComponent(safeNext(nextPath))}`);
  if (!ctx.profileActive) redirect("/denied?reason=account");
  return ctx;
}

/** Platform branch administration: grant + MFA (aal2), same rule as SQL. */
export async function requirePlatform(nextPath = "/platform"): Promise<AuthContext> {
  const ctx = await requireUser(nextPath);
  if (ctx.platformGrants.length === 0) redirect("/denied");
  if (!ctx.mfaFresh) redirect(`/mfa?next=${encodeURIComponent(nextPath)}`);
  return ctx;
}

/**
 * Resolve the active branch from the kv_branch cookie. The cookie is only a
 * preference: it is honoured only if it names a branch the user can
 * currently use. A tampered or stale cookie falls back to a safe choice.
 */
export async function getActiveMembership(ctx: AuthContext): Promise<Membership | null> {
  const wanted = (await cookies()).get(ACTIVE_BRANCH_COOKIE)?.value;
  const usable = ctx.usableMemberships;
  const match = usable.find((m) => m.branch_id === wanted);
  if (match) return match;
  return usable.length === 1 ? usable[0] : null;
}

type BranchRequirement = { roles?: Role[]; capability?: Capability; mfa?: boolean };

export async function requireBranch(
  nextPath: string,
  req: BranchRequirement,
): Promise<{ ctx: AuthContext; membership: Membership }> {
  const ctx = await requireUser(nextPath);
  const membership = await getActiveMembership(ctx);
  if (!membership) {
    if (ctx.usableMemberships.length > 1) redirect(`/select-branch?next=${encodeURIComponent(nextPath)}`);
    redirect("/denied?reason=no-branch");
  }
  if (req.roles && !req.roles.includes(membership.role)) redirect("/denied");
  if (req.capability && !hasCapability(membership, req.capability)) redirect("/denied");
  if (req.mfa && !ctx.mfaFresh) redirect(`/mfa?next=${encodeURIComponent(nextPath)}`);
  return { ctx, membership };
}
