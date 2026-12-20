import type { Metadata } from "next";
import { requireBranch } from "@/lib/authz/guards";
import { PageHeader } from "@/components/ui/misc";
import { ComingInPhase } from "@/components/shell/app-shell";

export const metadata: Metadata = { title: "POS" };

export default async function PosHome() {
  const { membership } = await requireBranch("/pos", { capability: "POS_SELL" });
  return (
    <>
      <PageHeader title="Point of sale" description={`Signed in to ${membership.branch_name}.`} />
      <ComingInPhase phase={5} title="Billing is not available yet">
        Retail and wholesale billing, per-line Godown/Shelf selection, payments, invoices and cash sessions are built in Phase 5. Nothing on this screen takes payments yet.
      </ComingInPhase>
    </>
  );
}
