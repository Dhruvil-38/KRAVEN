import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { safeRedirectPath } from "./redirects";

describe("safeRedirectPath (open-redirect protection)", () => {
  it("keeps same-origin paths and query strings", () => {
    expect(safeRedirectPath("/owner/access?x=1")).toBe("/owner/access?x=1");
    expect(safeRedirectPath("http://localhost:3000/invite/accept?token=ab")).toBe("/invite/accept?token=ab");
  });
  it.each([
    "https://evil.example/phish",
    "//evil.example/x",
    "/\\evil.example",
    "javascript:alert(1)",
    "http://localhost:3001/app",
  ])("rejects %s", (bad) => {
    expect(safeRedirectPath(bad)).toBe("/app");
  });
  it("falls back when empty", () => {
    expect(safeRedirectPath(undefined, "/login")).toBe("/login");
  });
});
