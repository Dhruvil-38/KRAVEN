import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatform } from "@/lib/authz/guards";
import { getBranchDetail, listActivity } from "@/features/branches/queries";
import { Alert, Card, CardHeader, DescriptionList, PageHeader, StatusChip } from "@/components/ui/misc";
import { BranchStatusActions } from "@/features/branches/components/status-actions";
import { BranchProfileForm } from "@/features/branches/components/profile-form";
import { BranchSettingsForm } from "@/features/branches/components/settings-form";
import { CountersPanel } from "@/features/branches/components/counters-panel";
import { ActivityTable } from "@/features/branches/components/activity-table";
import { StaffPanel } from "@/features/access/components/staff-panel";
import { requestForBranch } from "@/features/store-requests/queries";
import { formatDateTime, humanize } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Branch" };

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "users", label: "Users & access" },
  { key: "counters", label: "Counters & locations" },
  { key: "settings", label: "Settings" },
  { key: "profile", label: "Edit details" },
  { key: "activity", label: "Activity" },
] as const;

export default async function BranchDetailPage({ params, searchParams }: PageProps<"/platform/branches/[id]">) {
  const { id } = await params;
  const ctx = await requirePlatform(`/platform/branches/${id}`);
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "overview";

  const detail = await getBranchDetail(id);
  if (!detail) notFound();
  const { branch, settings } = detail;
  const activity = tab === "activity" || tab === "overview" ? await listActivity({ branchId: id, page: 1 }) : null;
  const activeOwners = detail.memberships.filter((m) => m.role === "OWNER_ADMIN" && m.status === "ACTIVE");
  const applicant = tab === "users" && activeOwners.length === 0 ? await requestForBranch(id) : null;

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/platform/branches" className="hover:text-brand-700">Branches</Link>}
        title={branch.name}
        description={<span className="inline-flex flex-wrap items-center gap-2"><span className="font-mono text-xs">{branch.code}</span><StatusChip status={branch.status} /></span>}
        actions={<BranchStatusActions branchId={branch.id} status={branch.status} name={branch.name} hasOwner={activeOwners.length > 0} />}
      />
      {sp.created === "1" && (
        <div className="mb-4">
          <Alert tone="ok" title="Branch created as Draft">
            Next: open <Link className="underline" href={`/platform/branches/${id}?tab=users`}>Users & access</Link> to invite the branch Owner, then activate the branch.
          </Alert>
        </div>
      )}
      {branch.status === "SUSPENDED" && branch.status_reason && (
        <div className="mb-4"><Alert tone="warn" title="Suspended">{branch.status_reason}</Alert></div>
      )}

      <nav aria-label="Branch sections" className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <Link key={t.key} href={`/platform/branches/${id}?tab=${t.key}`} aria-current={tab === t.key ? "page" : undefined}
            className={cn("shrink-0 border-b-2 px-3 py-2 text-sm transition-colors",
              tab === t.key ? "border-brand-700 font-medium text-brand-700" : "border-transparent text-ink-muted hover:text-ink")}>
            {t.label}
          </Link>
        ))}
      </nav>

      <div className="kv-enter">
        {tab === "overview" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Branch details" />
              <DescriptionList items={[
                { label: "Legal name", value: branch.legal_name },
                { label: "Address", value: [branch.address_line1, branch.address_line2, `${branch.city}, ${branch.state} ${branch.pincode}`].filter(Boolean).join(", ") },
                { label: "Phone", value: branch.phone },
                { label: "Email", value: branch.email },
                { label: "Timezone", value: branch.timezone },
                { label: "Registered", value: formatDateTime(branch.created_at) },
              ]} />
            </Card>
            <Card>
              <CardHeader title="Setup status" />
              <DescriptionList items={[
                { label: "Owner/Admin", value: activeOwners.length ? activeOwners.map((o) => o.full_name || o.email).join(", ") : <span className="text-warn-700">Not assigned</span> },
                { label: "Members", value: String(detail.memberships.filter((m) => m.status === "ACTIVE").length) },
                { label: "Counters", value: String(detail.counters.filter((c) => c.status === "ACTIVE").length) },
                { label: "Invoice prefix", value: settings?.invoice_prefix },
                { label: "GST", value: settings?.gst_registered ? `Registered · ${settings.gstin}` : "Not registered" },
                { label: "Invoice format", value: settings?.invoice_format },
              ]} />
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader title="Recent activity" />
              <ActivityTable rows={(activity?.rows ?? []).slice(0, 6)} />
            </Card>
          </div>
        )}
        {tab === "users" && (
          <StaffPanel
            branchId={id}
            viewerUserId={ctx.userId}
            members={detail.memberships}
            invitations={detail.invitations}
            assignments={detail.assignments}
            invitableRoles={["OWNER_ADMIN", "CASHIER", "INVENTORY_CAPTAIN"]}
            canManageOwners
            inviteDefaults={applicant ? { email: applicant.email, fullName: applicant.contact_name, role: "OWNER_ADMIN" } : undefined}
          />
        )}
        {tab === "counters" && (
          <div className="space-y-5">
            <Card>
              <CardHeader title="Billing counters" />
              <CountersPanel branchId={id} counters={detail.counters} canEdit={branch.status !== "ARCHIVED"} />
            </Card>
            <Card>
              <CardHeader title="Stock locations" description="Godown and Shelf are sellable; Quarantine never is." />
              <DescriptionList items={detail.locations.map((l) => ({ label: humanize(l.type), value: `${l.name}${l.is_sellable ? "" : " (not sellable)"}` }))} />
            </Card>
          </div>
        )}
        {tab === "settings" && settings && (
          <Card><CardHeader title="Branch settings" /><BranchSettingsForm branchId={id} settings={settings} readOnly={branch.status === "ARCHIVED"} /></Card>
        )}
        {tab === "profile" && (
          <Card><CardHeader title="Edit details" description="The branch code cannot be changed." /><BranchProfileForm branch={branch} /></Card>
        )}
        {tab === "activity" && (
          <Card><CardHeader title="Activity" /><ActivityTable rows={activity?.rows ?? []} /></Card>
        )}
      </div>
    </>
  );
}
