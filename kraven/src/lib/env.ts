import { z } from "zod";

/**
 * Public configuration. These two values are safe in the browser: the
 * publishable key only works through RLS. Secrets live in env.server.ts.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url().refine((u) => new URL(u).pathname === "/", "NEXT_PUBLIC_SUPABASE_URL must be the base URL only, e.g. https://<ref>.supabase.co (no /rest/v1)"),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.url(),
});

export const publicEnv = publicSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});

/** True while .env.local still holds the template values from .env.example. */
export const isPlaceholderConfig =
  publicEnv.NEXT_PUBLIC_SUPABASE_URL.includes("YOUR-PROJECT-REF") ||
  /^sb_publishable_x+$/.test(publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
