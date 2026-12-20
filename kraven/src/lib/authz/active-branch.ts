import "server-only";
import { cookies } from "next/headers";
import { ACTIVE_BRANCH_COOKIE } from "./constants";

/**
 * Store the user's branch preference. This is only a preference: every
 * request checks it again against live memberships (guards.getActiveMembership)
 * and RLS. Changing the cookie by hand cannot open another branch.
 */
export async function setActiveBranchCookie(branchId: string) {
  (await cookies()).set(ACTIVE_BRANCH_COOKIE, branchId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}
