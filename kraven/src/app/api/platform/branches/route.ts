import { guardPlatform } from "@/lib/authz/action-guards";
import { listBranches } from "@/features/branches/queries";
import { denied, json } from "@/lib/http";

/**
 * Platform-only branch list (JSON). The route handler checks again; the
 * pages being protected does not protect this API. RLS checks a third time.
 */
export async function GET(request: Request) {
  const g = await guardPlatform();
  if (!g.ok) return denied(g.status);
  const url = new URL(request.url);
  const result = await listBranches({
    q: url.searchParams.get("q") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    page: Number(url.searchParams.get("page") ?? 1) || 1,
  });
  if (result.error) return json({ error: "unavailable" }, 503);
  return json({ page: result.page, total: result.total, branches: result.rows });
}
