import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";

/**
 * PRIVILEGED client (secret key, bypasses RLS).
 *
 * Exactly three uses are allowed, all listed below. Each one must be called
 * only AFTER the caller has been authorized through an RLS-checked RPC
 * running as that user, and each one is logged by that RPC. Do not add
 * general data access here.
 */
function adminClient() {
  return createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, serverEnv().SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export type InviteDelivery = { delivered: true } | { delivered: false; reason: "existing_user" | "send_failed" };

/**
 * Use 1: email an invitation. The database has already validated and recorded
 * the invitation (create_invitation RPC). `redirectTo` carries the single-use,
 * email-bound acceptance link.
 */
export async function sendInviteEmail(email: string, redirectTo: string, fullName?: string): Promise<InviteDelivery> {
  const { error } = await adminClient().auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: fullName ? { full_name: fullName } : undefined,
  });
  if (!error) return { delivered: true };
  if (error.code === "email_exists" || /already been registered/i.test(error.message)) {
    return { delivered: false, reason: "existing_user" };
  }
  console.error("[admin] invite email failed", { code: error.code, status: error.status });
  return { delivered: false, reason: "send_failed" };
}

/**
 * Use 2: end every session of a user whose membership was suspended or revoked.
 * Access already stops on the next query, because RLS reads live membership
 * data; this also clears refresh tokens on that user's devices.
 */
export async function signOutUserEverywhere(userId: string): Promise<void> {
  const { error } = await adminClient().rpc("admin_sign_out_user", { p_user_id: userId });
  if (error) console.error("[admin] sign-out failed", { code: error.code });
}

export type CreateUserResult = { ok: true } | { ok: false; reason: "exists" | "weak_password" | "failed" };

/**
 * Use 3: create the login for someone accepting an invitation by LINK (when
 * no email was delivered). Called only after invitation_preview proved the
 * caller holds a valid, open invitation for exactly this email. Holding the
 * single-use link is the proof, exactly as with Supabase's own invite email.
 */
export async function createInvitedUser(email: string, password: string, fullName: string): Promise<CreateUserResult> {
  const { error } = await adminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: fullName ? { full_name: fullName } : undefined,
  });
  if (!error) return { ok: true };
  if (error.code === "email_exists" || /already been registered/i.test(error.message)) return { ok: false, reason: "exists" };
  if (error.code === "weak_password") return { ok: false, reason: "weak_password" };
  console.error("[admin] create invited user failed", { code: error.code, status: error.status });
  return { ok: false, reason: "failed" };
}
