import { requireBranch } from "@/lib/authz/guards";
import { AppShell } from "@/components/shell/app-shell";
import { CAPTAIN_NAV } from "@/components/shell/nav";
import { ROLE_LABEL } from "@/lib/authz/constants";

export default async function CaptainLayout({ children }: LayoutProps<"/captain">) {
  const { ctx, membership } = await requireBranch("/captain", { capability: "STOCK_TRANSFER" });
  return (
    <AppShell nav={CAPTAIN_NAV} areaLabel={ROLE_LABEL[membership.role]} contextLabel={`${membership.branch_name} · Inventory`}
      roleLabel={ROLE_LABEL[membership.role]} userLabel={ctx.email ?? ctx.fullName} canSwitchBranch={ctx.usableMemberships.length > 1}>
      {children}
    </AppShell>
  );
}
