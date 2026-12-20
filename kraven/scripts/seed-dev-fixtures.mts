/**
 * Seeds SYNTHETIC test fixtures into a DEVELOPMENT Supabase project for the
 * role-matrix tests. It refuses to run unless you explicitly name the dev
 * project ref, so it cannot touch production by accident.
 *
 *   KRAVEN_DEV_PROJECT_REF=abcd1234 \
 *   NEXT_PUBLIC_SUPABASE_URL=https://abcd1234.supabase.co \
 *   SUPABASE_SECRET_KEY=... KRAVEN_TEST_PASSWORD=... \
 *   node scripts/seed-dev-fixtures.mts
 *
 * Run it in your own terminal. Never paste the secret key into chat.
 */
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ref = process.env.KRAVEN_DEV_PROJECT_REF ?? "";
const secret = process.env.SUPABASE_SECRET_KEY ?? "";
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const password = process.env.KRAVEN_TEST_PASSWORD ?? "";

if (!ref || !url.startsWith(`https://${ref}.supabase.co`)) {
  console.error("Refusing: set KRAVEN_DEV_PROJECT_REF to your DEV project ref; it must match NEXT_PUBLIC_SUPABASE_URL.");
  process.exit(1);
}
if (!secret || !publishable || password.length < 12) {
  console.error("Set SUPABASE_SECRET_KEY, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and KRAVEN_TEST_PASSWORD (12+ chars, mixed case + digit).");
  process.exit(1);
}

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

async function ensureUser(email: string, fullName: string): Promise<string> {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
  if (data?.user) return data.user.id;
  if (error && !/already/i.test(error.message)) throw error;
  for (let page = 1; page < 20; page++) {
    const list = await admin.auth.admin.listUsers({ page, perPage: 200 });
    const u = list.data.users.find((x) => x.email === email);
    if (u) return u.id;
    if (list.data.users.length < 200) break;
  }
  throw new Error(`could not find ${email}`);
}

async function ensureBranch(code: string, name: string, city: string, pincode: string): Promise<string> {
  const existing = await admin.from("branches").select("id").eq("code", code).maybeSingle();
  if (existing.data) return existing.data.id;
  const { data, error } = await admin.from("branches")
    .insert({ code, name, address_line1: "Synthetic test address", city, state: "Gujarat", state_code: "24", pincode, status: "ACTIVE" })
    .select("id").single();
  if (error) throw error;
  await admin.from("branch_settings").insert({ branch_id: data.id, invoice_prefix: code.slice(0, 6) });
  await admin.from("billing_counters").insert({ branch_id: data.id, code: "C1", name: "Counter 1" });
  await admin.from("locations").insert([
    { branch_id: data.id, type: "GODOWN", name: "Godown", is_sellable: true },
    { branch_id: data.id, type: "SHELF", name: "Shelf", is_sellable: true },
    { branch_id: data.id, type: "QUARANTINE", name: "Quarantine", is_sellable: false },
  ]);
  return data.id;
}

async function member(branchId: string, userId: string, role: string, status = "ACTIVE") {
  const { error } = await admin.from("branch_memberships").upsert({ branch_id: branchId, user_id: userId, role, status }, { onConflict: "branch_id,user_id" });
  if (error) throw error;
}

const a = await ensureBranch("TESTA", "Branch A", "Ahmedabad", "380001");
const b = await ensureBranch("TESTB", "Branch B", "Surat", "395001");
const ids = {
  platform: await ensureUser("platform@kraven.test", "Test Platform"),
  ownerA: await ensureUser("owner.a@kraven.test", "Test Owner A"),
  cashierA: await ensureUser("cashier.a@kraven.test", "Test Cashier A"),
  captainA: await ensureUser("captain.a@kraven.test", "Test Captain A"),
  suspendedA: await ensureUser("suspended.a@kraven.test", "Test Suspended A"),
  cashierB: await ensureUser("cashier.b@kraven.test", "Test Cashier B"),
};
await member(a, ids.ownerA, "OWNER_ADMIN");
await member(a, ids.cashierA, "CASHIER");
await member(a, ids.captainA, "INVENTORY_CAPTAIN");
await member(a, ids.suspendedA, "CASHIER", "SUSPENDED");
await member(b, ids.cashierB, "CASHIER");
console.log("Branches and memberships ready.");

// Platform grant: this is the ONLY place outside the SQL editor that writes it,
// and it targets the synthetic test user in a dev project only.
const g = await admin.from("platform_access_grants").select("id").eq("user_id", ids.platform).is("revoked_at", null);
if (!g.data?.length) {
  await admin.from("platform_access_grants").insert([
    { user_id: ids.platform, capability: "BRANCH_PROVISION", note: "dev test fixture" },
    { user_id: ids.platform, capability: "CENTRAL_REPORTS", note: "dev test fixture" },
  ]);
}

// Enrol TOTP for the synthetic platform user and print the secret ONCE, for .env.test.local.
let jar: { name: string; value: string }[] = [];
const userClient = createServerClient(url, publishable, {
  cookies: { getAll: () => jar, setAll: (cs) => { jar = cs.map(({ name, value }) => ({ name, value })); } },
});
await userClient.auth.signInWithPassword({ email: "platform@kraven.test", password });
const factors = await userClient.auth.mfa.listFactors();
if (factors.data?.totp.some((f) => f.status === "verified")) {
  console.log("Platform test user already has TOTP. Reuse the KRAVEN_TEST_TOTP_SECRET you saved earlier.");
} else {
  const { totp } = await import("../tests/http/support.ts");
  const enrolled = await userClient.auth.mfa.enroll({ factorType: "totp", friendlyName: "test" });
  if (enrolled.error) throw enrolled.error;
  const v = await userClient.auth.mfa.challengeAndVerify({ factorId: enrolled.data.id, code: totp(enrolled.data.totp.secret) });
  if (v.error) throw v.error;
  console.log(`Save in kraven/.env.test.local (never commit):\nKRAVEN_TEST_TOTP_SECRET=${enrolled.data.totp.secret}`);
}
console.log("Done. All fixtures are synthetic.");
