"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { guardBranch, guardPlatform } from "@/lib/authz/action-guards";
import { sendInviteEmail, signOutUserEverywhere } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";
import { friendlyDbError } from "@/lib/db-errors";
import { ASSIGNABLE_PERMISSIONS, ROLES } from "@/lib/authz/constants";
import type { ActionResult } from "@/lib/action-result";

/**
 * The platform owner can act on any branch. Everyone else needs STAFF_MANAGE
 * in their ACTIVE branch, and the target branch must be that branch. Every
 * RPC below repeats these checks in the database, so tampered form data gets
 * nowhere.
 */
async function authorizeStaffAction(branchId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const platform = await guardPlatform();
  if (platform.ok) return { ok: true };
  const g = await guardBranch({ capability: "STAFF_MANAGE", mfa: true });
  if (!g.ok) return { ok: false, error: g.error };
  if (g.membership.branch_id !== branchId) return { ok: false, error: "You do not have access to that branch." };
  return { ok: true };
}

function revalidateAccess() {
  revalidatePath("/platform", "layout");
  revalidatePath("/owner", "layout");
}

export type InviteResult = ActionResult<{ link?: string; delivered: boolean }>;

const inviteSchema = z.object({
  branchId: z.uuid(),
  email: z.email("Enter a valid email address.").max(254),
  role: z.enum(ROLES),
  fullName: z.string().trim().max(120).optional(),
});

export async function inviteStaff(_prev: InviteResult | null, formData: FormData): Promise<InviteResult> {
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const auth = await authorizeStaffAction(parsed.data.branchId);
  if (!auth.ok) return { ok: false, error: auth.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("create_invitation", { p_branch_id: parsed.data.branchId, p_email: parsed.data.email, p_role: parsed.data.role })
    .single<{ invitation_id: string; token: string; expires_at: string }>();
  if (error || !data) return { ok: false, error: friendlyDbError(error) };

  const site = publicEnv.NEXT_PUBLIC_SITE_URL;
  // Email path: Supabase's confirm link signs the new user in, then asks for a password.
  const newUserLink = `${site}/invite/accept?token=${data.token}&new=1`;
  // Link path: the accept page lets the person sign in or create their login.
  const existingUserLink = `${site}/invite/accept?token=${data.token}`;

  let delivery: Awaited<ReturnType<typeof sendInviteEmail>>;
  try {
    delivery = await sendInviteEmail(parsed.data.email, newUserLink, parsed.data.fullName);
  } catch {
    delivery = { delivered: false, reason: "send_failed" };
  }
  revalidateAccess();

  if (delivery.delivered) {
    return { ok: true, message: `Invitation emailed to ${parsed.data.email}. It expires in 72 hours.`, data: { delivered: true } };
  }
  // The link is single-use and bound to the invited email address, so it is
  // safe to hand to the inviter to pass on.
  return {
    ok: true,
    message:
      delivery.reason === "existing_user"
        ? `${parsed.data.email} already has a KRAVEN login, so no email was sent. Send them this link; it expires in 72 hours and only works for their address.`
        : "The invitation was created, but the email could not be sent. Copy this link and send it to the person (WhatsApp, SMS). It expires in 72 hours, works once, and only for their email address.",
    data: { delivered: false, link: existingUserLink },
  };
}

/**
 * Replace an open or expired invitation with a fresh link (the old link stops
 * working). Tokens are stored only as hashes, so an old link can never be shown again.
 */
export async function reissueInvitation(_prev: InviteResult | null, formData: FormData): Promise<InviteResult> {
  const parsed = z.object({ invitationId: z.uuid(), branchId: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const auth = await authorizeStaffAction(parsed.data.branchId);
  if (!auth.ok) return { ok: false, error: auth.error };
  const supabase = await createClient();
  const { data: inv } = await supabase
    .from("branch_invitations")
    .select("email, role, accepted_at, revoked_at")
    .eq("id", parsed.data.invitationId)
    .eq("branch_id", parsed.data.branchId)
    .maybeSingle();
  if (!inv || inv.accepted_at) return { ok: false, error: "That invitation is no longer open." };
  if (!inv.revoked_at) {
    const { error } = await supabase.rpc("revoke_invitation", { p_invitation_id: parsed.data.invitationId });
    if (error) return { ok: false, error: friendlyDbError(error) };
  }
  const { data, error } = await supabase
    .rpc("create_invitation", { p_branch_id: parsed.data.branchId, p_email: inv.email, p_role: inv.role })
    .single<{ invitation_id: string; token: string; expires_at: string }>();
  if (error || !data) return { ok: false, error: friendlyDbError(error) };
  revalidateAccess();
  return {
    ok: true,
    message: `New link for ${inv.email}. The old link no longer works. Send this one; it expires in 72 hours.`,
    data: { delivered: false, link: `${publicEnv.NEXT_PUBLIC_SITE_URL}/invite/accept?token=${data.token}` },
  };
}

export async function revokeInvitation(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = z.object({ invitationId: z.uuid(), branchId: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const auth = await authorizeStaffAction(parsed.data.branchId);
  if (!auth.ok) return { ok: false, error: auth.error };
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_invitation", { p_invitation_id: parsed.data.invitationId });
  if (error) return { ok: false, error: friendlyDbError(error) };
  revalidateAccess();
  return { ok: true, message: "Invitation revoked." };
}

const membershipStatusSchema = z.object({
  membershipId: z.uuid(),
  branchId: z.uuid(),
  status: z.enum(["ACTIVE", "SUSPENDED", "REVOKED"]),
  reason: z.string().max(500).optional(),
});

export async function setMembershipStatus(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = membershipStatusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const auth = await authorizeStaffAction(parsed.data.branchId);
  if (!auth.ok) return { ok: false, error: auth.error };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_membership_status", {
    p_membership_id: parsed.data.membershipId,
    p_status: parsed.data.status,
    p_reason: parsed.data.reason ?? "",
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (parsed.data.status !== "ACTIVE") {
    // RLS already blocks the user's next query. This also ends their sessions
    // on every device. The user id comes from the database (read under RLS)
    // for the membership just authorised, never from the form.
    const { data: m } = await supabase
      .from("branch_memberships")
      .select("user_id")
      .eq("id", parsed.data.membershipId)
      .maybeSingle();
    if (m?.user_id) await signOutUserEverywhere(m.user_id).catch(() => undefined);
  }
  revalidateAccess();
  return { ok: true, message: parsed.data.status === "ACTIVE" ? "Access restored." : parsed.data.status === "SUSPENDED" ? "Access suspended." : "Access revoked." };
}

export async function setMemberRole(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ membershipId: z.uuid(), branchId: z.uuid(), role: z.enum(["CASHIER", "INVENTORY_CAPTAIN"]) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const auth = await authorizeStaffAction(parsed.data.branchId);
  if (!auth.ok) return { ok: false, error: auth.error };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_role", { p_membership_id: parsed.data.membershipId, p_role: parsed.data.role });
  if (error) return { ok: false, error: friendlyDbError(error) };
  revalidateAccess();
  return { ok: true, message: "Role updated." };
}

const grantSchema = z.object({
  branchId: z.uuid(),
  userId: z.uuid(),
  permission: z.enum(ASSIGNABLE_PERMISSIONS),
  expiresAt: z.preprocess((v) => (v === "" ? undefined : v), z.iso.date().optional()),
  reason: z.string().trim().max(300).optional(),
});

export async function grantPermission(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = grantSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const auth = await authorizeStaffAction(parsed.data.branchId);
  if (!auth.ok) return { ok: false, error: auth.error };
  const supabase = await createClient();
  const { error } = await supabase.rpc("grant_permission", {
    p_branch_id: parsed.data.branchId,
    p_user_id: parsed.data.userId,
    p_permission_code: parsed.data.permission,
    p_scope_counter_id: null,
    // End of the chosen day in IST.
    p_expires_at: parsed.data.expiresAt ? `${parsed.data.expiresAt}T23:59:59+05:30` : null,
    p_reason: parsed.data.reason ?? null,
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  revalidateAccess();
  return { ok: true, message: "Permission granted." };
}

export async function revokePermission(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = z.object({ assignmentId: z.uuid(), branchId: z.uuid(), reason: z.string().max(300).optional() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const auth = await authorizeStaffAction(parsed.data.branchId);
  if (!auth.ok) return { ok: false, error: auth.error };
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_permission", { p_assignment_id: parsed.data.assignmentId, p_reason: parsed.data.reason ?? null });
  if (error) return { ok: false, error: friendlyDbError(error) };
  revalidateAccess();
  return { ok: true, message: "Permission revoked." };
}
