import { describe, expect, it, vi } from "vitest";
import { friendlyDbError } from "./db-errors";

describe("friendlyDbError", () => {
  it("maps known RPC error keys", () => {
    expect(friendlyDbError({ code: "42501", message: "forbidden" })).toMatch(/permission/);
    expect(friendlyDbError({ code: "P0002", message: "invitation_invalid" })).toMatch(/invalid, expired/);
  });
  it("maps constraint names", () => {
    expect(friendlyDbError({ code: "23514", message: 'violates check constraint "branch_settings_gstin_required"' })).toMatch(/GSTIN/);
  });
  it("never leaks raw database text", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const out = friendlyDbError({ code: "XX000", message: "internal: relation secret_table at line 42" });
    expect(out).not.toMatch(/secret_table/);
  });
});
