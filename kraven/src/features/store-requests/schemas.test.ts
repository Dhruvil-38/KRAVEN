import { describe, expect, it } from "vitest";
import { storeRequestSchema } from "./schemas";

const valid = {
  business_name: "Sharma Kirana", contact_name: "Ravi Sharma", email: "ravi@example.test", phone: "9876543210",
  city: "Kheda", state_code: "24", business_type: "RETAIL", gstin: "", message: "", consent: "on",
};

describe("storeRequestSchema", () => {
  it("accepts a complete request and drops blank optional fields", () => {
    const r = storeRequestSchema.parse(valid);
    expect(r.gstin).toBeUndefined();
    expect(r.message).toBeUndefined();
  });
  it("upper-cases a valid GSTIN", () => {
    expect(storeRequestSchema.parse({ ...valid, gstin: "24aaaca1234a1z5" }).gstin).toBe("24AAACA1234A1Z5");
  });
  it("rejects bad phone, unknown state, missing consent", () => {
    expect(storeRequestSchema.safeParse({ ...valid, phone: "123" }).success).toBe(false);
    expect(storeRequestSchema.safeParse({ ...valid, state_code: "99" }).success).toBe(false);
    expect(storeRequestSchema.safeParse({ ...valid, consent: undefined }).success).toBe(false);
  });
});
