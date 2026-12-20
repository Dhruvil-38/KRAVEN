import type { Metadata } from "next";
import { requireBranch } from "@/lib/authz/guards";
import { PAGE_SIZE, listActivity } from "@/features/branches/queries";
import { Card, PageHeader } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";
import { ActivityTable } from "@/features/branches/components/activity-table";

export const metadata: Metadata = { title: "Activity logs" };

export default async function OwnerActivityPage({ searchParams }: PageProps<"/owner/activity">) {
  const { membership } = await requireBranch("/owner/activity", { roles: ["OWNER_ADMIN"], capability: "ACTIVITY_VIEW" });
  const sp = await searchParams;
  const page = Number(typeof sp.page === "string" ? sp.page : 1) || 1;
  const { rows, total } = await listActivity({ branchId: membership.branch_id, page });
  return (
    <>
      <PageHeader title="Activity logs" description="Append-only record of changes in this branch." />
      <Card>
        <ActivityTable rows={rows} />
        <Pagination page={page} total={total} pageSize={PAGE_SIZE} basePath="/owner/activity" params={{}} />
      </Card>
    </>
  );
}
