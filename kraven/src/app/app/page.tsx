import { redirect } from "next/navigation";
import { requireUser, getActiveMembership } from "@/lib/authz/guards";
import { ROLE_HOME } from "@/lib/authz/constants";

/** After sign-in: send each person to the right workspace. */
export default async function AppDispatcher() {
  const ctx = await requireUser("/app");
  const active = await getActiveMembership(ctx);
  if (active) redirect(ROLE_HOME[active.role]);
  if (ctx.usableMemberships.length > 1) redirect("/select-branch");
  if (ctx.platformGrants.length > 0) redirect("/platform");
  redirect("/select-branch");
}
