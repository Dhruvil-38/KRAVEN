import { createHmac } from "node:crypto";
import { createServerClient } from "@supabase/ssr";

export const BASE = process.env.KRAVEN_BASE_URL ?? "";
export const SUPABASE_URL = process.env.KRAVEN_E2E_SUPABASE_URL ?? "";
export const PUBLISHABLE_KEY = process.env.KRAVEN_E2E_PUBLISHABLE_KEY ?? "";
export const PASSWORD = process.env.KRAVEN_TEST_PASSWORD ?? "";
export const TOTP_SECRET = process.env.KRAVEN_TEST_TOTP_SECRET ?? "";
export const e2eEnabled = !!(BASE && SUPABASE_URL && PUBLISHABLE_KEY && PASSWORD);

/** Synthetic users created by scripts/seed-dev-fixtures.mts. Never real people. */
export const USERS = {
  platform: "platform@kraven.test",
  ownerA: "owner.a@kraven.test",
  cashierA: "cashier.a@kraven.test",
  captainA: "captain.a@kraven.test",
  suspendedA: "suspended.a@kraven.test",
  cashierB: "cashier.b@kraven.test",
} as const;

/** RFC 6238 TOTP (SHA-1, 30 s, 6 digits) for the synthetic platform user only. */
export function totp(base32Secret: string, now = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of base32Secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export type Session = { cookie: string; client: ReturnType<typeof createServerClient> };

/** Sign in like the browser does and capture the SSR auth cookies. */
export async function signIn(email: string, opts: { mfa?: boolean } = {}): Promise<Session> {
  let jar: { name: string; value: string }[] = [];
  const client = createServerClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => jar,
      setAll: (cs) => {
        for (const c of cs) {
          jar = jar.filter((x) => x.name !== c.name);
          if (c.value) jar.push({ name: c.name, value: c.value });
        }
      },
    },
  });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`sign-in failed for ${email}: ${error.message}`);
  if (opts.mfa) {
    const { data } = await client.auth.mfa.listFactors();
    const factor = data?.totp.find((f) => f.status === "verified");
    if (!factor || !TOTP_SECRET) throw new Error("platform test user has no TOTP factor / secret");
    const v = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(TOTP_SECRET) });
    if (v.error) throw new Error(`MFA failed: ${v.error.message}`);
  }
  return { cookie: jar.map((c) => `${c.name}=${c.value}`).join("; "), client };
}

export function get(path: string, session?: Session, extraCookie?: string) {
  const cookie = [session?.cookie, extraCookie].filter(Boolean).join("; ");
  return fetch(`${BASE}${path}`, { redirect: "manual", headers: cookie ? { cookie } : {} });
}

export function locationPath(res: Response): string | null {
  const l = res.headers.get("location");
  return l ? new URL(l, BASE).pathname : null;
}
