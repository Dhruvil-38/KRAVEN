import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * Read helpers. They use the USER's client, so RLS decides what comes back.
 * A branch this user may not see returns null, exactly like a branch that
 * does not exist.
 */
export const PAGE_SIZE = 20;
export const BRANCH_STATUSES = ["DRAFT", "ACTIVE", "SUSPENDED", "ARCHIVED"] as const;

export type BranchRow = { id: string; code: string; name: string; city: string; state: string; status: string; created_at: string };

export async function listBranches(opts: { q?: string; status?: string; page?: number }) {
  const supabase = await createClient();
  const page = Math.max(1, opts.page ?? 1);
  let query = supabase
    .from("branches")
    .select("id, code, name, city, state, status, created_at", { count: "exact" })
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  // Only letters, digits, spaces and hyphens reach the filter, so the
  // PostgREST filter syntax cannot be injected.
  const q = (opts.q ?? "").replace(/[^\p{L}\p{N} -]/gu, "").trim().slice(0, 60);
  if (q) query = query.or(`name.ilike.%${q}%,code.ilike.%${q}%,city.ilike.%${q}%`);
  if (opts.status && (BRANCH_STATUSES as readonly string[]).includes(opts.status)) {
    query = query.eq("status", opts.status as (typeof BRANCH_STATUSES)[number]);
  }
  const { data, count, error } = await query;
  return { rows: (data ?? []) as BranchRow[], total: count ?? 0, page, error: !!error };
}

export async function branchStatusCounts() {
  const supabase = await createClient();
  const { data } = await supabase.from("branches").select("status");
  const counts: Record<string, number> = { DRAFT: 0, ACTIVE: 0, SUSPENDED: 0, ARCHIVED: 0 };
  for (const r of data ?? []) counts[r.status] = (counts[r.status] ?? 0) + 1;
  return counts;
}

export type BranchDetail = NonNullable<Awaited<ReturnType<typeof getBranchDetail>>>;

export async function getBranchDetail(branchId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(branchId)) return null;
  const supabase = await createClient();
  const { data: branch } = await supabase.from("branches").select("*").eq("id", branchId).maybeSingle();
  if (!branch) return null;

  const [settings, counters, locations, memberships, invitations, assignments] = await Promise.all([
    supabase.from("branch_settings").select("*").eq("branch_id", branchId).maybeSingle(),
    supabase.from("billing_counters").select("id, code, name, status, created_at").eq("branch_id", branchId).order("code"),
    supabase.from("locations").select("id, type, name, is_sellable, status").eq("branch_id", branchId).order("type"),
    supabase
      .from("branch_memberships")
      .select("id, user_id, role, status, status_reason, created_at, profiles!branch_memberships_user_id_fkey(full_name, email, status)")
      .eq("branch_id", branchId)
      .order("created_at"),
    supabase
      .from("branch_invitations")
      .select("id, email, role, expires_at, created_at, accepted_at, revoked_at")
      .eq("branch_id", branchId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("user_permission_assignments")
      .select("id, user_id, permission_code, expires_at, granted_at, reason, revoked_at")
      .eq("branch_id", branchId)
      .is("revoked_at", null)
      .order("granted_at", { ascending: false }),
  ]);

  return {
    branch,
    settings: settings.data,
    counters: counters.data ?? [],
    locations: locations.data ?? [],
    memberships: (memberships.data ?? []).map((m) => {
      const p = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { full_name: string; email: string | null; status: string } | null;
      return { ...m, full_name: p?.full_name ?? "", email: p?.email ?? null, profile_status: p?.status ?? "ACTIVE" };
    }),
    invitations: invitations.data ?? [],
    assignments: (assignments.data ?? []).filter((a) => !a.expires_at || new Date(a.expires_at) > new Date()),
  };
}

export async function listActivity(opts: { branchId?: string; page?: number }) {
  const supabase = await createClient();
  const page = Math.max(1, opts.page ?? 1);
  let q = supabase
    .from("activity_logs")
    .select("id, branch_id, actor_id, action, entity_type, entity_id, details, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (opts.branchId) q = q.eq("branch_id", opts.branchId);
  const { data, count, error } = await q;
  const rows = data ?? [];

  // Resolve actor names that this viewer is allowed to see (RLS on profiles).
  const ids = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))] as string[];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: ps } = await supabase.from("profiles").select("user_id, full_name, email").in("user_id", ids);
    for (const p of ps ?? []) names.set(p.user_id, p.full_name || p.email || "User");
  }
  return {
    rows: rows.map((r) => ({ ...r, actor: r.actor_id ? names.get(r.actor_id) ?? "Staff member" : "System" })),
    total: count ?? 0,
    page,
    error: !!error,
  };
}
