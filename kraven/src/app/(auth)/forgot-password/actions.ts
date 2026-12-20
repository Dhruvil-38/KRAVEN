"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import type { ActionResult } from "@/lib/action-result";

export async function requestPasswordReset(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = z.object({ email: z.email("Enter a valid email address.").max(254) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/reset-password`,
  });
  if (error?.status === 429) return { ok: false, error: "Too many reset emails were sent recently. Please wait and try again later." };
  // Send failures (mail service not configured, sender not authorised) say
  // nothing about whether the account exists, so report them honestly.
  if (error) {
    console.error("[auth] password reset email failed:", error.code ?? error.status);
    return { ok: false, error: "The reset email could not be sent right now. Please try again later or contact your administrator." };
  }
  // The same answer whether or not the account exists (no account enumeration).
  return { ok: true, message: "If an account exists for that address, a reset link is on its way. It expires soon, so use it promptly." };
}
