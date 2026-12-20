import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatform } from "@/lib/authz/guards";
import { getStoreRequest } from "@/features/store-requests/queries";
import { rejectStoreRequest } from "@/features/store-requests/actions";
import { BUSINESS_TYPE_LABEL } from "@/features/store-requests/schemas";
import { stateName } from "@/features/branches/schemas";
import { Alert, Card, CardHeader, DescriptionList, PageHeader, StatusChip } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { buttonClass } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Store request" };

export default async function StoreRequestPage({ params }: PageProps<"/platform/requests/[id]">) {
  const { id } = await params;
  const ctx = await requirePlatform(`/platform/requests/${id}`);
  const r = await getStoreRequest(id);
  if (!r) notFound();
  const canDecide = r.status === "PENDING" && ctx.platformGrants.includes("BRANCH_PROVISION");

  return (
    <>
      <PageHeader eyebrow={<Link href="/platform/requests" className="hover:underline">Store requests</Link>}
        title={r.business_name}
        description={<span className="inline-flex items-center gap-2">Received {formatDateTime(r.created_at)} <StatusChip status={r.status} /></span>}
        actions={canDecide ? (
          <div className="flex flex-wrap gap-2">
            <Link href={`/platform/branches/new?request=${r.id}`} className={buttonClass("primary")}>Approve &amp; register branch</Link>
            <ConfirmDialog triggerLabel="Reject" triggerVariant="danger" title={`Reject the request from ${r.business_name}?`}
              description="The request is closed and kept for the record. The applicant is not notified automatically; contact them yourself. They may apply again later."
              confirmLabel="Reject request" confirmVariant="primary" action={rejectStoreRequest} hidden={{ requestId: r.id }} reason="required" />
          </div>
        ) : undefined} />

      {r.status === "APPROVED" && r.branch_id && (
        <div className="mb-4"><Alert tone="ok">Approved {formatDateTime(r.reviewed_at)}. <Link className="underline" href={`/platform/branches/${r.branch_id}?tab=users`}>Open the branch</Link> to invite {r.contact_name} as Owner and activate it.</Alert></div>
      )}
      {r.status === "REJECTED" && (
        <div className="mb-4"><Alert tone="warn" title={`Rejected ${formatDateTime(r.reviewed_at)}`}>Reason: {r.review_note}</Alert></div>
      )}

      <Card>
        <CardHeader title="Applicant" />
        <DescriptionList items={[
          { label: "Business", value: r.business_name },
          { label: "Type", value: BUSINESS_TYPE_LABEL[r.business_type as keyof typeof BUSINESS_TYPE_LABEL] ?? r.business_type },
          { label: "Contact person", value: r.contact_name },
          { label: "Email", value: <a className="text-brand-700 hover:underline" href={`mailto:${r.email}`}>{r.email}</a> },
          { label: "Mobile", value: <a className="text-brand-700 hover:underline" href={`tel:${r.phone}`}>{r.phone}</a> },
          { label: "Location", value: `${r.city}, ${stateName(r.state_code)}` },
          { label: "GSTIN", value: r.gstin ?? "Not given" },
        ]} />
        {r.message && (
          <div className="border-t border-line p-4 sm:p-5">
            <p className="text-xs text-ink-muted">Message</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{r.message}</p>
          </div>
        )}
      </Card>
    </>
  );
}
