import type { Metadata } from "next";
import Link from "next/link";
import { requirePlatform } from "@/lib/authz/guards";
import { PAGE_SIZE } from "@/features/branches/queries";
import { listStoreRequests } from "@/features/store-requests/queries";
import { BUSINESS_TYPE_LABEL, REQUEST_STATUSES } from "@/features/store-requests/schemas";
import { stateName } from "@/features/branches/schemas";
import { Alert, Card, EmptyState, PageHeader, StatusChip, TableWrap, td, th } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";
import { formatDateTime, humanize } from "@/lib/format";
import { cn } from "@/lib/cn";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Store requests" };

export default async function StoreRequestsPage({ searchParams }: PageProps<"/platform/requests">) {
  await requirePlatform("/platform/requests");
  const sp = await searchParams;
  const page = Number(typeof sp.page === "string" ? sp.page : 1) || 1;
  const { rows, total, status, error } = await listStoreRequests({ status: typeof sp.status === "string" ? sp.status : undefined, page });

  return (
    <>
      <PageHeader title="Store requests"
        description="Requests sent from the public “Open a store” page. Approve one to register its branch, or reject it with a reason." />
      <Card>
        <nav aria-label="Filter by status" className="flex flex-wrap gap-1 border-b border-line p-3">
          {REQUEST_STATUSES.map((s) => (
            <Link key={s} href={`/platform/requests?status=${s}`} aria-current={status === s ? "page" : undefined}
              className={cn("rounded-md px-2.5 py-1 text-sm", status === s ? "bg-brand-50 font-medium text-brand-700" : "text-ink-muted hover:bg-canvas")}>
              {humanize(s)}
            </Link>
          ))}
        </nav>
        {error ? (
          <div className="p-4"><Alert>Requests could not be loaded. Please retry.</Alert></div>
        ) : rows.length === 0 ? (
          <EmptyState title={status === "PENDING" ? "No requests waiting for review" : `No ${humanize(status).toLowerCase()} requests`}>
            {status === "PENDING" && "New requests from the public “Open a store” page appear here."}
          </EmptyState>
        ) : (
          <>
            <TableWrap label="Store requests">
              <thead>
                <tr><th className={th}>Business</th><th className={th}>Contact</th><th className={th}>Location</th><th className={th}>Type</th><th className={th}>Status</th><th className={th}>Received</th><th className={th}><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-canvas">
                    <td className={td}><Link className="font-medium text-brand-700 hover:underline" href={`/platform/requests/${r.id}`}>{r.business_name}</Link></td>
                    <td className={td}>{r.contact_name}<div className="text-xs text-ink-muted">{r.phone}</div></td>
                    <td className={td}>{r.city}, {stateName(r.state_code)}</td>
                    <td className={td}>{BUSINESS_TYPE_LABEL[r.business_type as keyof typeof BUSINESS_TYPE_LABEL] ?? r.business_type}</td>
                    <td className={td}><StatusChip status={r.status} /></td>
                    <td className={`${td} text-xs text-ink-muted`}>{formatDateTime(r.created_at)}</td>
                    <td className={`${td} whitespace-nowrap text-right`}>
                      {r.status === "PENDING" ? (
                        <div className="flex justify-end gap-2">
                          <Link href={`/platform/branches/new?request=${r.id}`} className={buttonClass("primary", "sm")}>Approve</Link>
                          <Link href={`/platform/requests/${r.id}`} className={buttonClass("secondary", "sm")}>Review / Reject</Link>
                        </div>
                      ) : (
                        <Link href={`/platform/requests/${r.id}`} className={buttonClass("ghost", "sm")}>View</Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <Pagination page={page} total={total} pageSize={PAGE_SIZE} basePath="/platform/requests" params={{ status }} />
          </>
        )}
      </Card>
    </>
  );
}
