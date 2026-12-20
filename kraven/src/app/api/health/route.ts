import { json } from "@/lib/http";

/** Liveness probe. Public, and returns no data. */
export function GET() {
  return json({ ok: true });
}
