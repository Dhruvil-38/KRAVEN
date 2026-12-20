import type { Metadata } from "next";
import { requireBranch } from "@/lib/authz/guards";
import { getBranchDetail } from "@/features/branches/queries";
import { PageHeader } from "@/components/ui/misc";
import { StaffPanel } from "@/features/access/components/staff-panel";

export const metadata: Metadata = { title: "User access" };

export default async function OwnerAccessPage() {
  const { ctx, membership } = await requireBranch("/owner/access", { roles: ["OWNER_ADMIN"], capability: "STAFF_MANAGE", mfa: true });
  const detail = await getBranchDetail(membership.branch_id);
  return (
    <>
      <PageHeader title="User access" description="Invite Cashiers and Inventory Captains, suspend access and grant narrow extra duties." />
      {detail && (
        <StaffPanel
          branchId={membership.branch_id}
          viewerUserId={ctx.userId}
          members={detail.memberships}
          invitations={detail.invitations}
          assignments={detail.assignments}
          invitableRoles={["CASHIER", "INVENTORY_CAPTAIN"]}
          canManageOwners={false}
        />
      )}
    </>
  );
}
