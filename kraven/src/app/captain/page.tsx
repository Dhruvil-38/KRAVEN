import type { Metadata } from "next";
import { requireBranch } from "@/lib/authz/guards";
import { PageHeader } from "@/components/ui/misc";
import { ComingInPhase } from "@/components/shell/app-shell";

export const metadata: Metadata = { title: "Inventory" };

export default async function CaptainHome() {
  const { membership } = await requireBranch("/captain", { capability: "STOCK_TRANSFER" });
  return (
    <>
      <PageHeader title="Inventory overview" description={`Signed in to ${membership.branch_name}.`} />
      <ComingInPhase phase={4} title="Stock views are not available yet">
        Godown and Shelf stock arrive in Phase 4; transfers and physical audits in Phase 6.
      </ComingInPhase>
    </>
  );
}
