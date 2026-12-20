import type { Metadata } from "next";
import { requireBranch } from "@/lib/authz/guards";
import { getBranchDetail } from "@/features/branches/queries";
import { Card, CardHeader, PageHeader } from "@/components/ui/misc";
import { CountersPanel } from "@/features/branches/components/counters-panel";

export const metadata: Metadata = { title: "Counters" };

export default async function OwnerCountersPage() {
  const { membership } = await requireBranch("/owner/counters", { roles: ["OWNER_ADMIN"], capability: "BRANCH_MANAGE" });
  const detail = await getBranchDetail(membership.branch_id);
  return (
    <>
      <PageHeader title="Counters" description="Billing counters share this branch's stock. Cashier assignment and cash sessions arrive in Phase 5." />
      <Card>
        <CardHeader title="Billing counters" />
        <CountersPanel branchId={membership.branch_id} counters={detail?.counters ?? []} canEdit />
      </Card>
    </>
  );
}
