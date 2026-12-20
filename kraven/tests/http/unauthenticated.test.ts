/**
 * Signed-out attack surface (threats T1, T2, T18). Run against a running app:
 *   KRAVEN_BASE_URL=http://localhost:3000 npm run test:http
 * No Supabase account is needed: these requests carry no session.
 */
import { describe, expect, it } from "vitest";

const BASE = process.env.KRAVEN_BASE_URL;
const d = BASE ? describe : describe.skip;

const get = (path: string, init?: RequestInit) => fetch(`${BASE}${path}`, { redirect: "manual", ...init });

d("signed-out visitor", () => {
  it.each([
    "/platform", "/platform/branches", "/platform/branches/00000000-0000-4000-8000-000000000001",
    "/owner", "/owner/access", "/owner/settings", "/pos", "/captain", "/app", "/select-branch",
    "/reports", "/settings", "/inventory", "/branches", "/cashier",
  ])("GET %s redirects to /login with no private data", async (path) => {
    const res = await get(path);
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!, BASE);
    expect(loc.pathname).toBe("/login");
    expect(loc.searchParams.get("next")).toBe(path);
    expect(await res.text()).not.toMatch(/KRAVEN platform|Owner \/ Admin|branch_id/);
  });

  it("/admin goes to /owner, which then requires login", async () => {
    const res = await get("/admin");
    expect([307, 308]).toContain(res.status);
    const next = new URL(res.headers.get("location")!, BASE).pathname;
    expect(next).toBe("/owner");
    const res2 = await get(next);
    expect(new URL(res2.headers.get("location")!, BASE).pathname).toBe("/login");
  });

  it.each(["/api/me", "/api/platform/branches", "/api/admin", "/api/platform/branches?status=ACTIVE"])(
    "GET %s returns 401 JSON with no data and no-store",
    async (path) => {
      const res = await get(path);
      expect(res.status).toBe(401);
      expect(res.headers.get("cache-control")).toMatch(/no-store/);
      expect(await res.json()).toEqual({ error: "unauthorized" });
    },
  );

  it("forged session cookies are rejected (signature verified)", async () => {
    const fake = Buffer.from(JSON.stringify({ access_token: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.sig", refresh_token: "x" })).toString("base64");
    const res = await get("/api/me", { headers: { cookie: `sb-127-auth-token=base64-${fake}` } });
    expect(res.status).toBe(401);
  });

  it("public pages and health check stay open", async () => {
    for (const p of ["/", "/stores", "/login", "/api/health"]) {
      const res = await get(p);
      expect(res.status, p).toBe(200);
    }
  });

  it("sends security headers", async () => {
    const res = await get("/login");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("content-security-policy")).toMatch(/frame-ancestors 'none'/);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-powered-by")).toBeNull();
  });

  it("login ?next cannot redirect off-site", async () => {
    const res = await get("/login?next=https://evil.example");
    expect(res.status).toBe(200);
  });
});
