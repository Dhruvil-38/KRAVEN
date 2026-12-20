import { requireBranch } from "@/lib/authz/guards";
import { AppShell } from "@/components/shell/app-shell";
import { CASHIER_NAV } from "@/components/shell/nav";
import { ROLE_LABEL } from "@/lib/authz/constants";

export default async function PosLayout({ children }: LayoutProps<"/pos">) {
  // POS needs the POS_SELL capability (Cashier and Owner). An Inventory Captain is denied.
  const { ctx, membership } = await requireBranch("/pos", { capability: "POS_SELL" });
  return (
    <AppShell nav={CASHIER_NAV} areaLabel={ROLE_LABEL[membership.role]} contextLabel={`${membership.branch_name} · POS`}
      roleLabel={ROLE_LABEL[membership.role]} userLabel={ctx.email ?? ctx.fullName} canSwitchBranch={ctx.usableMemberships.length > 1}>
      {children}
    </AppShell>
  );
}
