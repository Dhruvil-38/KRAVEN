import type { Metadata } from "next";
import Link from "next/link";
import { requirePlatform } from "@/lib/authz/guards";
import { BRANCH_STATUSES, PAGE_SIZE, listBranches } from "@/features/branches/queries";
import { Alert, Card, EmptyState, PageHeader, StatusChip, TableWrap, td, th } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";
import { buttonClass } from "@/components/ui/button";
import { formatDate, humanize } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Branches" };

export default async function BranchesPage({ searchParams }: PageProps<"/platform/branches">) {
  await requirePlatform("/platform/branches");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const page = Number(typeof sp.page === "string" ? sp.page : 1) || 1;
  const { rows, total, error } = await listBranches({ q, status, page });

  const tabHref = (s: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (s) p.set("status", s);
    return `/platform/branches${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Branches" actions={<Link href="/platform/branches/new" className={buttonClass("primary")}>Register branch</Link>} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:flex-row sm:items-center sm:justify-between">
          <nav aria-label="Filter by status" className="flex flex-wrap gap-1">
            {["", ...BRANCH_STATUSES].map((s) => (
              <Link key={s || "all"} href={tabHref(s)} aria-current={status === s ? "page" : undefined}
                className={cn("rounded-md px-2.5 py-1 text-sm", status === s ? "bg-brand-50 font-medium text-brand-700" : "text-ink-muted hover:bg-canvas")}>
                {s ? humanize(s) : "All"}
              </Link>
            ))}
          </nav>
          <form role="search" className="flex gap-2" action="/platform/branches">
            {status && <input type="hidden" name="status" value={status} />}
            <label htmlFor="q" className="sr-only">Search branches</label>
            <input id="q" name="q" defaultValue={q} placeholder="Name, code or city" maxLength={60}
              className="h-9 w-full rounded-md border border-line-strong bg-surface px-3 text-sm sm:w-64" />
            <button type="submit" className={buttonClass("secondary", "sm", "h-9")}>Search</button>
          </form>
        </div>
        {error ? (
          <div className="p-4"><Alert>Branches could not be loaded. Please retry.</Alert></div>
        ) : rows.length === 0 ? (
          <EmptyState title={q || status ? "No branches match these filters" : "No branches registered yet"}
            action={!q && !status ? <Link href="/platform/branches/new" className={buttonClass("primary", "sm")}>Register the first branch</Link> : undefined} />
        ) : (
          <>
            <TableWrap label="Branches">
              <thead>
                <tr><th className={th}>Branch</th><th className={th}>Code</th><th className={th}>City</th><th className={th}>Status</th><th className={th}>Registered</th></tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id} className="hover:bg-canvas">
                    <td className={td}><Link className="font-medium text-brand-700 hover:underline" href={`/platform/branches/${b.id}`}>{b.name}</Link></td>
                    <td className={`${td} font-mono text-xs`}>{b.code}</td>
                    <td className={td}>{b.city}, {b.state}</td>
                    <td className={td}><StatusChip status={b.status} /></td>
                    <td className={`${td} text-xs text-ink-muted`}>{formatDate(b.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <Pagination page={page} total={total} pageSize={PAGE_SIZE} basePath="/platform/branches" params={{ q, status }} />
          </>
        )}
      </Card>
    </>
  );
}
