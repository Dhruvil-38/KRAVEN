import { z } from "zod";

const opt = (s: z.ZodType<string>) => z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), s.optional());

export const INDIAN_STATES = [
  ["01", "Jammu and Kashmir"], ["02", "Himachal Pradesh"], ["03", "Punjab"], ["04", "Chandigarh"], ["05", "Uttarakhand"],
  ["06", "Haryana"], ["07", "Delhi"], ["08", "Rajasthan"], ["09", "Uttar Pradesh"], ["10", "Bihar"], ["11", "Sikkim"],
  ["12", "Arunachal Pradesh"], ["13", "Nagaland"], ["14", "Manipur"], ["15", "Mizoram"], ["16", "Tripura"], ["17", "Meghalaya"],
  ["18", "Assam"], ["19", "West Bengal"], ["20", "Jharkhand"], ["21", "Odisha"], ["22", "Chhattisgarh"], ["23", "Madhya Pradesh"],
  ["24", "Gujarat"], ["26", "Dadra and Nagar Haveli and Daman and Diu"], ["27", "Maharashtra"], ["29", "Karnataka"], ["30", "Goa"],
  ["31", "Lakshadweep"], ["32", "Kerala"], ["33", "Tamil Nadu"], ["34", "Puducherry"], ["35", "Andaman and Nicobar Islands"],
  ["36", "Telangana"], ["37", "Andhra Pradesh"], ["38", "Ladakh"],
] as const;

export const branchProfileSchema = z.object({
  name: z.string().trim().min(2, "Branch name: at least 2 characters.").max(120),
  legal_name: opt(z.string().trim().min(2).max(160)),
  address_line1: z.string().trim().min(2, "Enter the address.").max(200),
  address_line2: opt(z.string().trim().max(200)),
  city: z.string().trim().min(2, "Enter the city.").max(80),
  state_code: z.enum(INDIAN_STATES.map(([c]) => c) as [string, ...string[]], { message: "Choose a state." }),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit PIN code."),
  phone: opt(z.string().trim().regex(/^\+?[0-9]{10,13}$/, "Phone: 10–13 digits, optional leading +.")),
  email: opt(z.email("Enter a valid email.").max(254)),
  timezone: z.string().trim().min(3).max(64),
});

export const counterSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{1,10}$/, "Counter code: up to 10 letters, digits or hyphens."),
  name: z.string().trim().min(1, "Counter name required.").max(60),
});

export const createBranchSchema = branchProfileSchema.extend({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,10}$/, "Branch code: 2–10 letters or digits."),
  invoice_prefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,6}$/, "Invoice prefix: 1–6 letters or digits."),
  gst_registered: z.enum(["yes", "no"]),
  gstin: opt(z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid 15-character GSTIN.")),
  prices_include_tax: z.enum(["yes", "no"]),
  invoice_format: z.enum(["A4", "THERMAL"]),
  counters: z.array(counterSchema).min(1, "Add at least one counter.").max(50),
}).superRefine((v, ctx) => {
  if (v.gst_registered === "yes" && !v.gstin) ctx.addIssue({ code: "custom", path: ["gstin"], message: "A GST-registered branch needs its GSTIN." });
  if (v.gstin && v.gstin.slice(0, 2) !== v.state_code) ctx.addIssue({ code: "custom", path: ["gstin"], message: "GSTIN must start with the branch's state code." });
  const codes = v.counters.map((c) => c.code);
  if (new Set(codes).size !== codes.length) ctx.addIssue({ code: "custom", path: ["counters"], message: "Counter codes must be unique." });
});

export const branchSettingsSchema = z.object({
  invoice_prefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,6}$/, "Invoice prefix: 1–6 letters or digits."),
  gst_registered: z.enum(["yes", "no"]),
  gstin: opt(z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid 15-character GSTIN.")),
  prices_include_tax: z.enum(["yes", "no"]),
  invoice_format: z.enum(["A4", "THERMAL"]),
  rounding_mode: z.enum(["NONE", "NEAREST_RUPEE"]),
  invoice_footer_note: opt(z.string().trim().max(300)),
  return_max_amount: z.coerce.number().min(0).max(10_000_000),
  return_max_qty: z.coerce.number().min(0).max(1_000_000),
  return_window_days: z.coerce.number().int().min(0).max(365),
  whatsapp_mode: z.enum(["DISABLED", "CLICK_TO_CHAT"]),
}).superRefine((v, ctx) => {
  if (v.gst_registered === "yes" && !v.gstin) ctx.addIssue({ code: "custom", path: ["gstin"], message: "A GST-registered branch needs its GSTIN." });
});

export function stateName(code: string | null | undefined): string {
  return INDIAN_STATES.find(([c]) => c === code)?.[1] ?? "";
}
