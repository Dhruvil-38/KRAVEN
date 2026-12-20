import { guardUser } from "@/lib/authz/action-guards";
import { denied, json } from "@/lib/http";

/** The caller's own access summary (their own data only). */
export async function GET() {
  const g = await guardUser();
  if (!g.ok) return denied(g.status);
  const { ctx } = g;
  return json({
    userId: ctx.userId,
    aal: ctx.aal,
    platform: ctx.platformActive,
    branches: ctx.usableMemberships.map((m) => ({ id: m.branch_id, code: m.branch_code, role: m.role })),
  });
}
