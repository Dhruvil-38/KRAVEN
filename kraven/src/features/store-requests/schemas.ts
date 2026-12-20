import { z } from "zod";
import { INDIAN_STATES } from "@/features/branches/schemas";

export const BUSINESS_TYPES = ["RETAIL", "WHOLESALE", "CONVENIENCE", "MIXED"] as const;
export const BUSINESS_TYPE_LABEL: Record<(typeof BUSINESS_TYPES)[number], string> = {
  RETAIL: "Retail store",
  WHOLESALE: "Wholesale",
  CONVENIENCE: "Convenience store",
  MIXED: "Retail + wholesale",
};
export const REQUEST_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

const optional = (s: z.ZodType<string>) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), s.optional());

/** Mirrors the store_requests table constraints; the database checks again. */
export const storeRequestSchema = z.object({
  business_name: z.string().trim().min(2, "Enter the business name.").max(120),
  contact_name: z.string().trim().min(2, "Enter your name.").max(120),
  email: z.email("Enter a valid email address.").max(254),
  phone: z.string().trim().regex(/^\+?[0-9]{10,13}$/, "Phone: 10–13 digits, optional leading +."),
  city: z.string().trim().min(2, "Enter the city.").max(80),
  state_code: z.enum(INDIAN_STATES.map(([c]) => c) as [string, ...string[]], { message: "Choose a state." }),
  business_type: z.enum(BUSINESS_TYPES, { message: "Choose the type of business." }),
  gstin: optional(
    z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid 15-character GSTIN, or leave it blank."),
  ),
  message: optional(z.string().trim().max(2000, "Keep the message under 2000 characters.")),
  consent: z.literal("on", { message: "Please agree so we can contact you about this request." }),
});
