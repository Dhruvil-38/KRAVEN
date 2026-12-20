import type { Metadata } from "next";
import { MinimalHeader } from "@/components/shell/minimal-header";
import { HeaderSignOut } from "@/components/shell/header-sign-out";
import Link from "next/link";
import { requireUser } from "@/lib/authz/guards";
import { ROLE_LABEL } from "@/lib/authz/constants";
import { Alert, StatusChip } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";
import { signOut } from "@/app/(auth)/login/actions";
import { BranchPicker } from "./branch-picker";

export const metadata: Metadata = { title: "Choose a branch", robots: { index: false } };

export default async function SelectBranchPage({ searchParams }: PageProps<"/select-branch">) {
  const { next } = await searchParams;
  const ctx = await requireUser("/select-branch");
  const unusable = ctx.memberships.filter((m) => !ctx.usableMemberships.includes(m));

  return (
    <>
      <MinimalHeader section="Choose a branch" actions={<HeaderSignOut />} />
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="kv-enter space-y-4 rounded-lg border border-line bg-surface p-6 shadow-sm">
          <div>
            <h1 className="text-lg font-semibold">Choose a branch</h1>
            <p className="mt-1 text-sm text-ink-muted">Signed in as {ctx.email}</p>
          </div>
          {ctx.usableMemberships.length > 0 ? (
            <BranchPicker
              next={typeof next === "string" ? next : undefined}
              options={ctx.usableMemberships.map((m) => ({ branchId: m.branch_id, name: m.branch_name, code: m.branch_code, roleLabel: ROLE_LABEL[m.role] }))}
            />
          ) : (
            <Alert tone="warn" title="No active branch access">
              You are not an active member of any open branch. Ask your branch Owner for an invitation.
            </Alert>
          )}
          {unusable.length > 0 && (
            <div className="border-t border-line pt-3">
              <p className="mb-2 text-xs font-medium text-ink-muted">Unavailable</p>
              <ul className="space-y-1 text-sm">
                {unusable.map((m) => (
                  <li key={m.membership_id} className="flex items-center justify-between gap-2">
                    <span>{m.branch_name}</span>
                    <StatusChip status={m.status !== "ACTIVE" ? m.status : m.branch_status} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {ctx.platformGrants.length > 0 && (
            <Link href="/platform" className={buttonClass("ghost", "md", "w-full")}>Open platform administration</Link>
          )}
          <form action={signOut}>
            <button type="submit" className="w-full text-center text-sm text-ink-muted hover:text-ink">Sign out</button>
          </form>
        </div>
      </div>
    </main>
    </>
  );
}
