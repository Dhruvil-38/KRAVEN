import type { Metadata } from "next";
import Link from "next/link";
import { requireBranch } from "@/lib/authz/guards";
import { getBranchDetail } from "@/features/branches/queries";
import { Card, CardHeader, DescriptionList, PageHeader } from "@/components/ui/misc";
import { ComingInPhase } from "@/components/shell/app-shell";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Owner overview" };

export default async function OwnerOverview() {
  const { membership } = await requireBranch("/owner", { roles: ["OWNER_ADMIN"], mfa: true });
  const detail = await getBranchDetail(membership.branch_id);
  const members = detail?.memberships.filter((m) => m.status === "ACTIVE") ?? [];
  const pendingInvites = detail?.invitations.filter((i) => !i.accepted_at && !i.revoked_at && new Date(i.expires_at) > new Date()) ?? [];

  return (
    <>
      <PageHeader title="Overview" description={`${membership.branch_name}: branch setup and team.`} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Active team members", value: members.length, href: "/owner/access" },
          { label: "Pending invitations", value: pendingInvites.length, href: "/owner/access" },
          { label: "Active counters", value: detail?.counters.filter((c) => c.status === "ACTIVE").length ?? 0, href: "/owner/counters" },
          { label: "Extra permissions", value: detail?.assignments.length ?? 0, href: "/owner/access" },
        ].map((t) => (
          <Link key={t.label} href={t.href} className="rounded-lg border border-line bg-surface p-4 transition-colors hover:border-brand-200">
            <p className="text-xs text-ink-muted">{t.label}</p>
            <p className="mt-1 text-2xl font-semibold">{t.value}</p>
          </Link>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Branch" actions={<Link href="/owner/settings" className={buttonClass("ghost", "sm")}>Settings</Link>} />
          <DescriptionList items={[
            { label: "Invoice prefix", value: detail?.settings?.invoice_prefix },
            { label: "GST", value: detail?.settings?.gst_registered ? `Registered · ${detail.settings.gstin}` : "Not registered" },
            { label: "Timezone", value: detail?.branch.timezone },
            { label: "Return window", value: detail?.settings ? `${detail.settings.return_window_days} days` : null },
          ]} />
        </Card>
        <ComingInPhase phase={4} title="Sales, stock and money dashboards">
          Live sales, stock value, expiry alerts and cash summaries appear here once products, POS and finance modules are built.
        </ComingInPhase>
      </div>
    </>
  );
}
