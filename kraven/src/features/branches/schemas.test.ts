import { describe, expect, it } from "vitest";
import { createBranchSchema } from "./schemas";

const base = {
  code: "ahm01", name: "KRAVEN Ahmedabad", address_line1: "1 CG Road", city: "Ahmedabad", state_code: "24",
  pincode: "380009", timezone: "Asia/Kolkata", invoice_prefix: "ahm", gst_registered: "no", prices_include_tax: "yes",
  invoice_format: "A4", counters: [{ code: "c1", name: "Counter 1" }],
};

describe("createBranchSchema", () => {
  it("accepts a valid branch and normalises codes to upper case", () => {
    const r = createBranchSchema.parse(base);
    expect(r.code).toBe("AHM01");
    expect(r.invoice_prefix).toBe("AHM");
    expect(r.counters[0].code).toBe("C1");
  });
  it("requires a GSTIN when GST-registered (no invented tax data)", () => {
    const r = createBranchSchema.safeParse({ ...base, gst_registered: "yes" });
    expect(r.success).toBe(false);
  });
  it("rejects a GSTIN from another state", () => {
    const r = createBranchSchema.safeParse({ ...base, gst_registered: "yes", gstin: "27AAPFU0939F1ZV" });
    expect(r.success).toBe(false);
  });
  it("accepts a matching-state GSTIN", () => {
    expect(createBranchSchema.safeParse({ ...base, gst_registered: "yes", gstin: "24AAPFU0939F1ZV" }).success).toBe(true);
  });
  it("rejects duplicate counter codes and empty counter lists", () => {
    expect(createBranchSchema.safeParse({ ...base, counters: [{ code: "C1", name: "a" }, { code: "c1", name: "b" }] }).success).toBe(false);
    expect(createBranchSchema.safeParse({ ...base, counters: [] }).success).toBe(false);
  });
  it("rejects bad PIN codes and branch codes", () => {
    expect(createBranchSchema.safeParse({ ...base, pincode: "012345" }).success).toBe(false);
    expect(createBranchSchema.safeParse({ ...base, code: "A" }).success).toBe(false);
    expect(createBranchSchema.safeParse({ ...base, code: "AHM 01" }).success).toBe(false);
  });
});
