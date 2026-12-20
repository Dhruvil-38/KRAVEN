import type { Metadata } from "next";
import Link from "next/link";
import { requirePlatform } from "@/lib/authz/guards";
import { Alert, PageHeader } from "@/components/ui/misc";
import { CreateBranchWizard, type BranchPrefill } from "@/features/branches/components/create-branch-wizard";
import { getStoreRequest } from "@/features/store-requests/queries";

export const metadata: Metadata = { title: "Register branch" };

export default async function NewBranchPage({ searchParams }: PageProps<"/platform/branches/new">) {
  await requirePlatform("/platform/branches/new");
  const sp = await searchParams;
  const request = typeof sp.request === "string" ? await getStoreRequest(sp.request) : null;
  const usable = request?.status === "PENDING" ? request : null;
  const prefill: BranchPrefill | undefined = usable
    ? { requestId: usable.id, name: usable.business_name, city: usable.city, state_code: usable.state_code, phone: usable.phone, email: usable.email, gstin: usable.gstin }
    : undefined;
  return (
    <>
      <PageHeader eyebrow="Branches" title="Register a branch" description="Branch code, address, tax and invoice setup, and initial counters." />
      {usable && (
        <div className="mb-4">
          <Alert tone="info" title={`Approving the request from ${usable.business_name}`}>
            Details from the request are filled in; complete the address, PIN code and branch code. <Link className="underline" href={`/platform/requests/${usable.id}`}>Back to the request</Link>
          </Alert>
        </div>
      )}
      {request && !usable && (
        <div className="mb-4"><Alert tone="warn">That store request was already {request.status.toLowerCase()}, so this is a normal branch registration.</Alert></div>
      )}
      <CreateBranchWizard prefill={prefill} />
    </>
  );
}
