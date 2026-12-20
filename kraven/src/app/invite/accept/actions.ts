"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { guardUser } from "@/lib/authz/action-guards";
import { setActiveBranchCookie } from "@/lib/authz/active-branch";
import { passwordSchema } from "@/lib/auth/password";
import { friendlyDbError } from "@/lib/db-errors";
import { createInvitedUser } from "@/lib/supabase/admin";
import type { ActionResult } from "@/lib/action-result";

const schema = z.object({
  token: z.string().regex(/^[0-9a-f]{64}$/, "This invitation link is not valid."),
  setPassword: z.enum(["yes", "no"]),
  password: z.string().optional(),
  confirm: z.string().optional(),
});

export async function acceptInvitation(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const g = await guardUser();
  if (!g.ok) return { ok: false, error: g.error };
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  if (parsed.data.setPassword === "yes") {
    const pw = passwordSchema.safeParse(parsed.data.password ?? "");
    if (!pw.success) return { ok: false, error: pw.error.issues[0].message };
    if (parsed.data.password !== parsed.data.confirm) return { ok: false, error: "Passwords do not match." };
    const { error } = await supabase.auth.updateUser({ password: pw.data });
    if (error && error.code !== "same_password") {
      return { ok: false, error: error.code === "weak_password" ? "That password is too weak or has appeared in a data breach." : "Your password could not be saved." };
    }
  }

  // The database verifies: token hash, expiry, single use, revocation, and
  // that the signed-in user's VERIFIED email matches the invitation.
  const { data, error } = await supabase.rpc("accept_invitation", { p_token: parsed.data.token });
  if (error) return { ok: false, error: friendlyDbError(error) };
  await setActiveBranchCookie(String(data));
  redirect("/app");
}

const createSchema = z.object({
  token: z.string().regex(/^[0-9a-f]{64}$/, "This invitation link is not valid."),
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  password: z.string(),
  confirm: z.string(),
});

/**
 * Signed-out person with an invitation LINK (no email delivered): create the
 * login for the invited address, sign in, accept. The database checks the
 * token again inside accept_invitation, so this cannot widen access.
 */
export async function createAccountAndAccept(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const pw = passwordSchema.safeParse(parsed.data.password);
  if (!pw.success) return { ok: false, error: pw.error.issues[0].message };
  if (parsed.data.password !== parsed.data.confirm) return { ok: false, error: "Passwords do not match." };

  const supabase = await createClient();
  const { data: rows } = await supabase.rpc("invitation_preview", { p_token: parsed.data.token });
  const invite = Array.isArray(rows) ? (rows[0] as { email: string } | undefined) : undefined;
  if (!invite) return { ok: false, error: "This invitation link is invalid, expired or already used." };

  const created = await createInvitedUser(invite.email, pw.data, parsed.data.fullName);
  if (!created.ok) {
    if (created.reason === "exists") return { ok: false, error: `A KRAVEN login already exists for ${invite.email}. Use “Sign in to accept” below.` };
    if (created.reason === "weak_password") return { ok: false, error: "That password is too weak or has appeared in a data breach. Choose another." };
    return { ok: false, error: "Your account could not be created. Please try again." };
  }

  const { error: signInError } = await supabase.auth.signInWithPassword({ email: invite.email, password: pw.data });
  if (signInError) return { ok: false, error: "Your account was created. Please sign in to finish accepting." };

  const { data, error } = await supabase.rpc("accept_invitation", { p_token: parsed.data.token });
  if (error) return { ok: false, error: friendlyDbError(error) };
  await setActiveBranchCookie(String(data));
  redirect("/app");
}
