import type { Metadata } from "next";
import Link from "next/link";
import { requirePlatform } from "@/lib/authz/guards";
import { branchStatusCounts, listActivity } from "@/features/branches/queries";
import { pendingRequestCount } from "@/features/store-requests/queries";
import { Alert, Card, CardHeader, PageHeader } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";
import { ActivityTable } from "@/features/branches/components/activity-table";

export const metadata: Metadata = { title: "Platform" };

export default async function PlatformOverview() {
  await requirePlatform("/platform");
  const [counts, activity, pending] = await Promise.all([branchStatusCounts(), listActivity({ page: 1 }), pendingRequestCount()]);
  const tiles = [
    { label: "Active", value: counts.ACTIVE, href: "/platform/branches?status=ACTIVE" },
    { label: "Draft", value: counts.DRAFT, href: "/platform/branches?status=DRAFT" },
    { label: "Suspended", value: counts.SUSPENDED, href: "/platform/branches?status=SUSPENDED" },
    { label: "Archived", value: counts.ARCHIVED, href: "/platform/branches?status=ARCHIVED" },
  ];
  return (
    <>
      <PageHeader
        title="Platform overview"
        description="Register branches, assign their Owners and control their status. Branch activity is isolated; only this console sees every branch."
        actions={<Link href="/platform/branches/new" className={buttonClass("primary")}>Register branch</Link>}
      />
      {pending > 0 && (
        <div className="mb-5">
          <Alert tone="info" title={`${pending} store request${pending === 1 ? "" : "s"} waiting for review`}>
            <Link className="underline" href="/platform/requests">Review store requests</Link>
          </Alert>
        </div>
      )}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="rounded-lg border border-line bg-surface p-4 transition-colors hover:border-brand-200">
            <p className="text-xs text-ink-muted">{t.label} branches</p>
            <p className="mt-1 text-2xl font-semibold text-ink">{t.value}</p>
          </Link>
        ))}
      </div>
      <Card>
        <CardHeader title="Recent activity" actions={<Link href="/platform/activity" className={buttonClass("ghost", "sm")}>View all</Link>} />
        <ActivityTable rows={activity.rows.slice(0, 8)} />
      </Card>
    </>
  );
}
