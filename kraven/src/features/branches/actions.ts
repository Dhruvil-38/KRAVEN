"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { guardBranch, guardPlatform } from "@/lib/authz/action-guards";
import { friendlyDbError } from "@/lib/db-errors";
import { fieldErrorsFromZod, type ActionResult } from "@/lib/action-result";
import { sendInviteEmail } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";
import { branchProfileSchema, branchSettingsSchema, counterSchema, createBranchSchema, stateName } from "./schemas";

function profilePayload(v: z.infer<typeof branchProfileSchema>) {
  return {
    name: v.name, legal_name: v.legal_name ?? null, address_line1: v.address_line1, address_line2: v.address_line2 ?? null,
    city: v.city, state: stateName(v.state_code), state_code: v.state_code, pincode: v.pincode,
    phone: v.phone ?? null, email: v.email ?? null, timezone: v.timezone,
  };
}

/** Create branch wizard (platform only). The RPC re-checks the grant plus MFA. */
/** What the platform admin needs to hand the new branch to the applicant. */
export type Handover = {
  branchId: string; branchName: string; applicantName: string; email: string; phone: string;
  link: string | null; emailed: boolean; activated: boolean; problems: string[];
};
export type CreateBranchResult = ActionResult<Handover>;

export async function createBranch(_prev: CreateBranchResult | null, formData: FormData): Promise<CreateBranchResult> {
  const g = await guardPlatform();
  if (!g.ok) return { ok: false, error: g.error };

  let counters: unknown = [];
  try {
    counters = JSON.parse(String(formData.get("counters") ?? "[]"));
  } catch {
    return { ok: false, error: "Counter list is invalid." };
  }
  const parsed = createBranchSchema.safeParse({ ...Object.fromEntries(formData), counters });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message, fieldErrors: fieldErrorsFromZod(parsed.error.issues) };
  }
  const v = parsed.data;
  const requestId = z.uuid().safeParse(formData.get("requestId"));
  const supabase = await createClient();
  const payload = {
    ...profilePayload(v),
    code: v.code,
    invoice_prefix: v.invoice_prefix,
    gst_registered: v.gst_registered === "yes",
    gstin: v.gstin ?? null,
    prices_include_tax: v.prices_include_tax === "yes",
    invoice_format: v.invoice_format,
    counters: v.counters,
  };
  // From a store request: create the branch and approve the request in one transaction.
  const { data, error } = requestId.success
    ? await supabase.rpc("create_branch_from_request", { p_request_id: requestId.data, p: payload })
    : await supabase.rpc("create_branch", { p: payload });
  if (error) return { ok: false, error: friendlyDbError(error) };
  revalidatePath("/platform", "layout");
  if (!requestId.success) redirect(`/platform/branches/${data}?created=1`);
  return handOverToApplicant(String(data), requestId.data, v.name);
}

/**
 * Approval in one step: after the branch exists, activate it and invite the
 * applicant as its Owner. Each step goes through its own RPC (same database
 * checks as doing it by hand); any step that fails is reported, never hidden.
 */
async function handOverToApplicant(branchId: string, requestId: string, branchName: string): Promise<CreateBranchResult> {
  const supabase = await createClient();
  const problems: string[] = [];
  const { data: req } = await supabase
    .from("store_requests").select("contact_name, email, phone").eq("id", requestId).maybeSingle();
  if (!req) redirect(`/platform/branches/${branchId}?created=1&tab=users`);

  const { error: statusError } = await supabase.rpc("set_branch_status", {
    p_branch_id: branchId, p_status: "ACTIVE", p_reason: "Store request approved",
  });
  if (statusError) problems.push(`The branch could not be activated: ${friendlyDbError(statusError)}`);

  let link: string | null = null;
  let emailed = false;
  const { data: inv, error: invError } = await supabase
    .rpc("create_invitation", { p_branch_id: branchId, p_email: req.email, p_role: "OWNER_ADMIN" })
    .single<{ invitation_id: string; token: string; expires_at: string }>();
  if (invError || !inv) {
    problems.push(`The Owner invitation could not be created: ${friendlyDbError(invError)}`);
  } else {
    const site = publicEnv.NEXT_PUBLIC_SITE_URL;
    link = `${site}/invite/accept?token=${inv.token}`;
    try {
      const d = await sendInviteEmail(req.email, `${link}&new=1`, req.contact_name);
      emailed = d.delivered;
    } catch {
      emailed = false;
    }
  }
  revalidatePath("/platform", "layout");
  return {
    ok: true,
    message: "Store approved.",
    data: {
      branchId, branchName, applicantName: req.contact_name, email: req.email, phone: req.phone,
      link, emailed, activated: !statusError, problems,
    },
  };
}

export async function updateBranchProfile(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const g = await guardPlatform();
  if (!g.ok) return { ok: false, error: g.error };
  const branchId = z.uuid().safeParse(formData.get("branchId"));
  const parsed = branchProfileSchema.safeParse(Object.fromEntries(formData));
  if (!branchId.success) return { ok: false, error: "Unknown branch." };
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message, fieldErrors: fieldErrorsFromZod(parsed.error.issues) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_branch", { p_branch_id: branchId.data, p: profilePayload(parsed.data) });
  if (error) return { ok: false, error: friendlyDbError(error) };
  revalidatePath(`/platform/branches/${branchId.data}`);
  return { ok: true, message: "Branch details saved." };
}

const statusSchema = z.object({
  branchId: z.uuid(),
  status: z.enum(["ACTIVE", "SUSPENDED", "ARCHIVED"]),
  reason: z.string().max(500).optional(),
});

export async function setBranchStatus(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const g = await guardPlatform();
  if (!g.ok) return { ok: false, error: g.error };
  const parsed = statusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_branch_status", {
    p_branch_id: parsed.data.branchId,
    p_status: parsed.data.status,
    p_reason: parsed.data.reason ?? "",
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  revalidatePath("/platform", "layout");
  return { ok: true, message: "Branch status updated." };
}

/**
 * Branch settings: callable by the platform, or by the branch's own Owner
 * (BRANCH_MANAGE, MFA). The RPC re-checks both.
 */
export async function updateBranchSettings(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const branchId = z.uuid().safeParse(formData.get("branchId"));
  if (!branchId.success) return { ok: false, error: "Unknown branch." };
  const platform = await guardPlatform();
  if (!platform.ok) {
    const g = await guardBranch({ capability: "BRANCH_MANAGE", mfa: true });
    if (!g.ok) return { ok: false, error: g.error };
    if (g.membership.branch_id !== branchId.data) return { ok: false, error: "You do not have access to that branch." };
  }
  const parsed = branchSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message, fieldErrors: fieldErrorsFromZod(parsed.error.issues) };
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_branch_settings", {
    p_branch_id: branchId.data,
    p: {
      invoice_prefix: v.invoice_prefix,
      gst_registered: v.gst_registered === "yes",
      gstin: v.gstin ?? null,
      prices_include_tax: v.prices_include_tax === "yes",
      invoice_format: v.invoice_format,
      rounding_mode: v.rounding_mode,
      invoice_footer_note: v.invoice_footer_note ?? null,
      return_max_amount: v.return_max_amount,
      return_max_qty: v.return_max_qty,
      return_window_days: v.return_window_days,
      whatsapp_mode: v.whatsapp_mode,
    },
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  revalidatePath("/platform", "layout");
  revalidatePath("/owner", "layout");
  return { ok: true, message: "Settings saved." };
}

/** Add a billing counter: platform, or the branch Owner. RLS re-checks the insert. */
export async function addCounter(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const branchId = z.uuid().safeParse(formData.get("branchId"));
  if (!branchId.success) return { ok: false, error: "Unknown branch." };
  const platform = await guardPlatform();
  if (!platform.ok) {
    const g = await guardBranch({ capability: "BRANCH_MANAGE" });
    if (!g.ok) return { ok: false, error: g.error };
    if (g.membership.branch_id !== branchId.data) return { ok: false, error: "You do not have access to that branch." };
  }
  const parsed = counterSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.from("billing_counters").insert({ branch_id: branchId.data, ...parsed.data });
  if (error) return { ok: false, error: friendlyDbError(error) };
  revalidatePath("/platform", "layout");
  revalidatePath("/owner", "layout");
  return { ok: true, message: `Counter ${parsed.data.code} added.` };
}

export async function setCounterStatus(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = z.object({ counterId: z.uuid(), branchId: z.uuid(), status: z.enum(["ACTIVE", "INACTIVE"]) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const platform = await guardPlatform();
  if (!platform.ok) {
    const g = await guardBranch({ capability: "BRANCH_MANAGE" });
    if (!g.ok) return { ok: false, error: g.error };
    if (g.membership.branch_id !== parsed.data.branchId) return { ok: false, error: "You do not have access to that branch." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("billing_counters")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.counterId)
    .eq("branch_id", parsed.data.branchId)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!data?.length) return { ok: false, error: "That counter was not found." };
  revalidatePath("/platform", "layout");
  revalidatePath("/owner", "layout");
  return { ok: true, message: parsed.data.status === "ACTIVE" ? "Counter reactivated." : "Counter deactivated." };
}
