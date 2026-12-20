import type { Metadata } from "next";
import { requireBranch } from "@/lib/authz/guards";
import { getBranchDetail } from "@/features/branches/queries";
import { Card, CardHeader, PageHeader } from "@/components/ui/misc";
import { BranchSettingsForm } from "@/features/branches/components/settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function OwnerSettingsPage() {
  const { membership } = await requireBranch("/owner/settings", { roles: ["OWNER_ADMIN"], capability: "BRANCH_MANAGE", mfa: true });
  const detail = await getBranchDetail(membership.branch_id);
  return (
    <>
      <PageHeader title="Settings" description="Invoice, tax and cashier limits for this branch. Address changes go through the platform owner." />
      {detail?.settings && (
        <Card><CardHeader title="Branch settings" /><BranchSettingsForm branchId={membership.branch_id} settings={detail.settings} /></Card>
      )}
    </>
  );
}
