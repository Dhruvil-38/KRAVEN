import "server-only";
import { createClient } from "@/lib/supabase/server";
import { PAGE_SIZE } from "@/features/branches/queries";
import { REQUEST_STATUSES, type RequestStatus } from "./schemas";

/** RLS returns rows only to the platform (with MFA); everyone else sees none. */
export type StoreRequestRow = {
  id: string; business_name: string; contact_name: string; email: string; phone: string; city: string; state_code: string;
  business_type: string; gstin: string | null; message: string | null; status: RequestStatus; review_note: string | null;
  reviewed_at: string | null; branch_id: string | null; created_at: string;
};

const COLUMNS = "id, business_name, contact_name, email, phone, city, state_code, business_type, gstin, message, status, review_note, reviewed_at, branch_id, created_at";

export async function listStoreRequests(opts: { status?: string; page?: number }) {
  const supabase = await createClient();
  const page = Math.max(1, opts.page ?? 1);
  const status = (REQUEST_STATUSES as readonly string[]).includes(opts.status ?? "") ? (opts.status as RequestStatus) : "PENDING";
  const { data, count, error } = await supabase
    .from("store_requests")
    .select(COLUMNS, { count: "exact" })
    .eq("status", status)
    .order("created_at", { ascending: status !== "PENDING" ? false : true })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  return { rows: (data ?? []) as StoreRequestRow[], total: count ?? 0, page, status, error: !!error };
}

export async function getStoreRequest(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("store_requests").select(COLUMNS).eq("id", id).maybeSingle();
  return (data as StoreRequestRow | null) ?? null;
}

export async function pendingRequestCount() {
  const supabase = await createClient();
  const { count } = await supabase.from("store_requests").select("id", { count: "exact", head: true }).eq("status", "PENDING");
  return count ?? 0;
}

/** The approved request behind a branch, if any: used to pre-fill the Owner invitation. */
export async function requestForBranch(branchId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("store_requests").select("email, contact_name").eq("branch_id", branchId).maybeSingle();
  return data as { email: string; contact_name: string } | null;
}
