/**
 * Signed-in security matrix (threats T1–T7, T12, T16) against a DEV Supabase
 * project seeded with scripts/seed-dev-fixtures.mts. Requires:
 *   KRAVEN_BASE_URL, KRAVEN_E2E_SUPABASE_URL, KRAVEN_E2E_PUBLISHABLE_KEY,
 *   KRAVEN_TEST_PASSWORD, KRAVEN_TEST_TOTP_SECRET (see docs/02-supabase-setup-guide.md).
 * Skipped automatically when those are not set.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { USERS, e2eEnabled, get, locationPath, signIn, type Session } from "./support";

const d = e2eEnabled ? describe : describe.skip;

d("role and branch isolation through the running app", () => {
  const s: Record<string, Session> = {};
  let branchA = "";
  let branchB = "";

  beforeAll(async () => {
    s.ownerA = await signIn(USERS.ownerA);
    s.cashierA = await signIn(USERS.cashierA);
    s.captainA = await signIn(USERS.captainA);
    s.cashierB = await signIn(USERS.cashierB);
    s.suspendedA = await signIn(USERS.suspendedA);
    s.platformNoMfa = await signIn(USERS.platform);
    s.platform = await signIn(USERS.platform, { mfa: true });
    const a = await s.cashierA.client.from("branches").select("id").single();
    const b = await s.cashierB.client.from("branches").select("id").single();
    branchA = a.data!.id;
    branchB = b.data!.id;
  });

  // ---- URL guessing (T1) -----------------------------------------------------
  it.each([
    ["cashierA", "/owner", "/denied"],
    ["cashierA", "/owner/access", "/denied"],
    ["cashierA", "/platform", "/denied"],
    ["cashierA", "/captain", "/denied"],
    ["captainA", "/pos", "/denied"],
    ["captainA", "/owner", "/denied"],
    ["captainA", "/platform/branches", "/denied"],
    ["ownerA", "/platform", "/denied"],
    ["ownerA", "/owner", "/mfa"],
    ["platformNoMfa", "/platform", "/mfa"],
    ["suspendedA", "/pos", "/denied"],
  ])("%s → %s is redirected to %s", async (who, path, target) => {
    const res = await get(path, s[who]);
    expect(res.status).toBe(307);
    expect(locationPath(res)).toBe(target);
  });

  it.each([["cashierA", "/pos"], ["captainA", "/captain"], ["platform", "/platform"]])("%s can open %s", async (who, path) => {
    const res = await get(path, s[who]);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
  });

  // ---- Direct API calls (T2) -------------------------------------------------
  it.each(["cashierA", "captainA", "ownerA", "platformNoMfa", "suspendedA"])("%s gets 403 from /api/platform/branches", async (who) => {
    const res = await get("/api/platform/branches", s[who]);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
  });
  it("platform owner with MFA gets the branch list", async () => {
    const res = await get("/api/platform/branches", s.platform);
    expect(res.status).toBe(200);
  });

  // ---- Branch cookie tampering (T5) ------------------------------------------
  it("cashier A forging kv_branch=<branch B> still only sees branch A", async () => {
    const res = await get("/api/me", s.cashierA, `kv_branch=${branchB}`);
    const body = await res.json();
    expect(body.branches.map((b: { id: string }) => b.id)).toEqual([branchA]);
    const page = await get("/pos", s.cashierA, `kv_branch=${branchB}`);
    const html = await page.text();
    expect(html).not.toContain("Branch B");
  });

  // ---- Direct Supabase REST (T3/T4/T6/T16) -----------------------------------
  it("cashier A cannot read branch B rows by id", async () => {
    const { data } = await s.cashierA.client.from("branches").select("id").eq("id", branchB);
    expect(data).toEqual([]);
    const counters = await s.cashierA.client.from("billing_counters").select("id").eq("branch_id", branchB);
    expect(counters.data).toEqual([]);
  });
  it("cashier A cannot escalate via REST", async () => {
    const ins = await s.cashierA.client.from("branch_memberships").insert({ branch_id: branchA, user_id: "00000000-0000-0000-0000-000000000000", role: "OWNER_ADMIN" });
    expect(ins.error?.code).toBe("42501");
    const grant = await s.cashierA.client.from("platform_access_grants").insert({ user_id: "00000000-0000-0000-0000-000000000000", capability: "BRANCH_PROVISION" });
    expect(grant.error?.code).toBe("42501");
    const rpc = await s.cashierA.client.rpc("create_branch", { p: {} });
    expect(rpc.error?.code).toBe("42501");
  });
  it("branch Owner cannot create branches or invite Owners", async () => {
    const rpc = await s.ownerA.client.rpc("create_branch", { p: {} });
    expect(rpc.error?.message).toBe("forbidden");
    const inv = await s.ownerA.client.rpc("create_invitation", { p_branch_id: branchA, p_email: "x@kraven.test", p_role: "OWNER_ADMIN" });
    expect(inv.error?.message).toBe("forbidden");
  });
  it("editing user_metadata grants nothing", async () => {
    await s.cashierA.client.auth.updateUser({ data: { role: "OWNER_ADMIN", branch_id: branchB } });
    const res = await get("/owner", s.cashierA);
    expect(locationPath(res)).toBe("/denied");
    const { data } = await s.cashierA.client.from("activity_logs").select("id").limit(1);
    expect(data).toEqual([]);
  });
});
