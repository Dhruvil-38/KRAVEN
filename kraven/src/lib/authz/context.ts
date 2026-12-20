import "server-only";
import { cache } from "react";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ROLES, PLATFORM_CAPABILITIES, type Capability, type Role } from "./constants";

const membershipSchema = z.object({
  membership_id: z.uuid(),
  branch_id: z.uuid(),
  branch_code: z.string(),
  branch_name: z.string(),
  branch_status: z.enum(["DRAFT", "ACTIVE", "SUSPENDED", "ARCHIVED"]),
  role: z.enum(ROLES),
  status: z.enum(["ACTIVE", "SUSPENDED", "REVOKED"]),
  capabilities: z.array(z.string()),
});

const contextSchema = z.object({
  user_id: z.uuid(),
  full_name: z.string().nullable(),
  profile_status: z.enum(["ACTIVE", "DISABLED"]).nullable(),
  aal: z.string(),
  platform_grants: z.array(z.enum(PLATFORM_CAPABILITIES)),
  memberships: z.array(membershipSchema),
});

export type Membership = z.infer<typeof membershipSchema> & { capabilities: Capability[] };

export type AuthContext = {
  userId: string;
  email: string | null;
  fullName: string;
  aal: "aal1" | "aal2";
  /** aal2 AND the authenticator code was entered within MFA_MAX_AGE_SECONDS. */
  mfaFresh: boolean;
  profileActive: boolean;
  /** Platform grants held, whether or not this session has passed MFA. */
  platformGrants: z.infer<typeof contextSchema>["platform_grants"];
  /** Platform authority usable now: grant + aal2, the same rule as the database. */
  platformActive: boolean;
  memberships: Membership[];
  /** Memberships that work right now (active membership in an active branch). */
  usableMemberships: Membership[];
};

/**
 * Who is calling, re-derived for every request from:
 *   1. a cryptographically verified JWT (getClaims verifies the signature), and
 *   2. the database's live membership tables (my_context RPC).
 * Never from cookies the client controls, user_metadata or request bodies.
 * React `cache` dedupes it within one render pass.
 */
/**
 * Admin areas ask for the authenticator code again after this long, even if
 * the login session is still valid (stricter than the database, which only
 * checks aal2). Limits the damage of a session left open on a shared PC.
 */
export const MFA_MAX_AGE_SECONDS = 8 * 60 * 60;

export function isMfaFresh(amr: unknown, now = Date.now() / 1000): boolean {
  if (!Array.isArray(amr)) return false;
  const times = amr
    .filter((e): e is { method: string; timestamp: number } => !!e && typeof e === "object" && "method" in e && "timestamp" in e)
    .filter((e) => e.method === "totp" && typeof e.timestamp === "number")
    .map((e) => e.timestamp);
  if (times.length === 0) return false;
  const age = now - Math.max(...times);
  return age >= -60 && age <= MFA_MAX_AGE_SECONDS;
}

export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData?.claims?.sub) return null;

  const { data, error } = await supabase.rpc("my_context");
  if (error || !data) return null;
  const parsed = contextSchema.safeParse(data);
  if (!parsed.success) {
    console.error("[authz] my_context shape mismatch");
    return null;
  }
  const ctx = parsed.data;
  if (ctx.user_id !== claimsData.claims.sub) return null;

  const aal = ctx.aal === "aal2" ? "aal2" : "aal1";
  const mfaFresh = aal === "aal2" && isMfaFresh(claimsData.claims.amr);
  const profileActive = ctx.profile_status === "ACTIVE";
  const memberships = ctx.memberships as Membership[];
  return {
    userId: ctx.user_id,
    email: typeof claimsData.claims.email === "string" ? claimsData.claims.email : null,
    fullName: ctx.full_name ?? "",
    aal,
    mfaFresh,
    profileActive,
    platformGrants: ctx.platform_grants,
    platformActive: profileActive && mfaFresh && ctx.platform_grants.length > 0,
    memberships,
    usableMemberships: profileActive
      ? memberships.filter((m) => m.status === "ACTIVE" && m.branch_status === "ACTIVE")
      : [],
  };
});

export function hasCapability(m: Membership | null | undefined, cap: Capability): boolean {
  return !!m && m.capabilities.includes(cap);
}

export function roleOf(m: Membership): Role {
  return m.role;
}
