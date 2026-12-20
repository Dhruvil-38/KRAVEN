"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { guardUser } from "@/lib/authz/action-guards";
import { setActiveBranchCookie } from "@/lib/authz/active-branch";
import { ROLE_HOME } from "@/lib/authz/constants";
import { safeRedirectPath } from "@/lib/auth/redirects";
import type { ActionResult } from "@/lib/action-result";

/** Branch switcher: checks membership on the server before switching. */
export async function selectBranch(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const g = await guardUser();
  if (!g.ok) return { ok: false, error: g.error };
  const parsed = z.object({ branchId: z.uuid(), next: z.string().optional() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Choose a branch." };

  const membership = g.ctx.usableMemberships.find((m) => m.branch_id === parsed.data.branchId);
  if (!membership) return { ok: false, error: "You do not have access to that branch." };

  await setActiveBranchCookie(membership.branch_id);
  const next = safeRedirectPath(parsed.data.next, ROLE_HOME[membership.role]);
  redirect(next === "/app" ? ROLE_HOME[membership.role] : next);
}
