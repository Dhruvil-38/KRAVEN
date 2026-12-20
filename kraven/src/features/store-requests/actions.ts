"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { guardPlatform } from "@/lib/authz/action-guards";
import { friendlyDbError } from "@/lib/db-errors";
import { fieldErrorsFromZod, type ActionResult } from "@/lib/action-result";
import { storeRequestSchema } from "./schemas";

const RECEIVED =
  "Thank you. Your request has been received. The KRAVEN team will review it and contact you by email or phone.";

/** Public: anyone may submit. The database enforces limits and validation again. */
export async function submitStoreRequest(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  // Honeypot: real visitors never see or fill this field.
  if (String(formData.get("website") ?? "") !== "") return { ok: true, message: RECEIVED };

  const parsed = storeRequestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message, fieldErrors: fieldErrorsFromZod(parsed.error.issues) };
  }
  const { business_name, contact_name, email, phone, city, state_code, business_type, gstin, message } = parsed.data;
  const v = { business_name, contact_name, email, phone, city, state_code, business_type };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_store_request", { p: { ...v, gstin: gstin ?? null, message: message ?? null } });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, message: RECEIVED };
}

export async function rejectStoreRequest(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const g = await guardPlatform();
  if (!g.ok) return { ok: false, error: g.error };
  const id = z.uuid().safeParse(formData.get("requestId"));
  if (!id.success) return { ok: false, error: "Unknown request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reject_store_request", { p_request_id: id.data, p_note: String(formData.get("reason") ?? "") });
  if (error) return { ok: false, error: friendlyDbError(error) };
  revalidatePath("/platform", "layout");
  return { ok: true, message: "Request rejected." };
}
