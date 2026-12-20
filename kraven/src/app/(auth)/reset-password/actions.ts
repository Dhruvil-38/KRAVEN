"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { guardUser } from "@/lib/authz/action-guards";
import type { ActionResult } from "@/lib/action-result";
import { passwordSchema } from "@/lib/auth/password";

export async function updatePassword(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const g = await guardUser();
  if (!g.ok) return { ok: false, error: "Your reset link has expired. Request a new one." };
  const parsed = z
    .object({ password: passwordSchema, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { message: "Passwords do not match.", path: ["confirm"] })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "weak_password") return { ok: false, error: "That password is too weak or has appeared in a data breach. Choose another." };
    if (error.code === "same_password") return { ok: false, error: "Choose a password you have not used before." };
    return { ok: false, error: "Your password could not be changed. Please try again." };
  }
  redirect("/app");
}
