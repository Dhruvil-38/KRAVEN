"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/auth/redirects";
import type { ActionResult } from "@/lib/action-result";

const schema = z.object({
  email: z.email("Enter a valid email address.").max(254),
  password: z.string().min(1, "Enter your password.").max(200),
  next: z.string().max(500).optional(),
});

export async function signIn(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    // One message for every failure, so it never reveals whether an account exists.
    if (error.code === "email_not_confirmed") return { ok: false, error: "Please confirm your email address first." };
    // status 0 / fetch failures mean Supabase was not reached at all.
    if (!error.status || error.name === "AuthRetryableFetchError")
      return { ok: false, error: "Sign-in service is unreachable. Check your connection and try again." };
    if (error.status === 429) return { ok: false, error: "Too many attempts. Please wait a few minutes and try again." };
    return { ok: false, error: "Email or password is incorrect." };
  }
  redirect(safeRedirectPath(parsed.data.next));
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
