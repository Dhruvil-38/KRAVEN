import "server-only";
import { getAuthContext, hasCapability, type AuthContext, type Membership } from "./context";
import { getActiveMembership } from "./guards";
import type { Capability, Role } from "./constants";

/**
 * Guards for Server Actions and Route Handlers. They return a result instead
 * of redirecting, so APIs can answer 401/403 and forms can show a message.
 * The database RPC each action calls checks everything again.
 */
export type GuardFailure = { ok: false; status: 401 | 403; error: string };
export type GuardSuccess<T> = { ok: true } & T;

export async function guardUser(): Promise<GuardFailure | GuardSuccess<{ ctx: AuthContext }>> {
  const ctx = await getAuthContext();
  if (!ctx) return { ok: false, status: 401, error: "Please sign in again." };
  if (!ctx.profileActive) return { ok: false, status: 403, error: "Your account is disabled." };
  return { ok: true, ctx };
}

export async function guardPlatform(): Promise<GuardFailure | GuardSuccess<{ ctx: AuthContext }>> {
  const g = await guardUser();
  if (!g.ok) return g;
  if (!g.ctx.platformActive) {
    return { ok: false, status: 403, error: "Platform access requires an authorised account with two-step verification." };
  }
  return g;
}

export async function guardBranch(req: {
  roles?: Role[];
  capability?: Capability;
  mfa?: boolean;
}): Promise<GuardFailure | GuardSuccess<{ ctx: AuthContext; membership: Membership }>> {
  const g = await guardUser();
  if (!g.ok) return g;
  const membership = await getActiveMembership(g.ctx);
  if (!membership) return { ok: false, status: 403, error: "Select a branch you have access to." };
  if (req.roles && !req.roles.includes(membership.role)) return { ok: false, status: 403, error: "You do not have access to this action." };
  if (req.capability && !hasCapability(membership, req.capability)) return { ok: false, status: 403, error: "You do not have access to this action." };
  if (req.mfa && !g.ctx.mfaFresh) return { ok: false, status: 403, error: "Please enter your authenticator code again (open Two-step verification from the account menu)." };
  return { ok: true, ctx: g.ctx, membership };
}
