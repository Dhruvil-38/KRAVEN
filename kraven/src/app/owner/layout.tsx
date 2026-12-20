import { requireBranch } from "@/lib/authz/guards";
import { AppShell } from "@/components/shell/app-shell";
import { OWNER_NAV } from "@/components/shell/nav";
import { ROLE_LABEL } from "@/lib/authz/constants";

export default async function OwnerLayout({ children }: LayoutProps<"/owner">) {
  // Every /owner page also calls requireBranch itself (layouts persist across navigation).
  const { ctx, membership } = await requireBranch("/owner", { roles: ["OWNER_ADMIN"], mfa: true });
  return (
    <AppShell nav={OWNER_NAV} areaLabel={ROLE_LABEL[membership.role]} contextLabel={`${membership.branch_name} · ${membership.branch_code}`}
      roleLabel={ROLE_LABEL[membership.role]} userLabel={ctx.email ?? ctx.fullName} canSwitchBranch={ctx.usableMemberships.length > 1}>
      {children}
    </AppShell>
  );
}
