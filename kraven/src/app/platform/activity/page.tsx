import type { Metadata } from "next";
import { requirePlatform } from "@/lib/authz/guards";
import { PAGE_SIZE, listActivity } from "@/features/branches/queries";
import { Card, PageHeader } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";
import { ActivityTable } from "@/features/branches/components/activity-table";

export const metadata: Metadata = { title: "Platform activity" };

export default async function PlatformActivityPage({ searchParams }: PageProps<"/platform/activity">) {
  await requirePlatform("/platform/activity");
  const sp = await searchParams;
  const page = Number(typeof sp.page === "string" ? sp.page : 1) || 1;
  const { rows, total } = await listActivity({ page });
  return (
    <>
      <PageHeader title="Activity" description="Append-only record of administrative changes across all branches." />
      <Card>
        <ActivityTable rows={rows} />
        <Pagination page={page} total={total} pageSize={PAGE_SIZE} basePath="/platform/activity" params={{}} />
      </Card>
    </>
  );
}
