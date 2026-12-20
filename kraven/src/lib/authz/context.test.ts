import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
const { isMfaFresh, MFA_MAX_AGE_SECONDS } = await import("./context");

describe("isMfaFresh", () => {
  const now = 1_800_000_000;
  it("accepts a recent TOTP verification", () => {
    expect(isMfaFresh([{ method: "password", timestamp: now - 100 }, { method: "totp", timestamp: now - 60 }], now)).toBe(true);
  });
  it("rejects an old one, password-only, and junk", () => {
    expect(isMfaFresh([{ method: "totp", timestamp: now - MFA_MAX_AGE_SECONDS - 1 }], now)).toBe(false);
    expect(isMfaFresh([{ method: "password", timestamp: now }], now)).toBe(false);
    expect(isMfaFresh(undefined, now)).toBe(false);
    expect(isMfaFresh([{ method: "totp", timestamp: "x" }], now)).toBe(false);
  });
});
