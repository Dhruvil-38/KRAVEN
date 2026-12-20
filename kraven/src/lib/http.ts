import "server-only";
import { NextResponse } from "next/server";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** 401/403 with a generic body: never says whether a record exists. */
export function denied(status: 401 | 403) {
  return json({ error: status === 401 ? "unauthorized" : "forbidden" }, status);
}
