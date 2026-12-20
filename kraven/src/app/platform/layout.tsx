import { requirePlatform } from "@/lib/authz/guards";
import { AppShell } from "@/components/shell/app-shell";
import { PLATFORM_NAV } from "@/components/shell/nav";

export default async function PlatformLayout({ children }: LayoutProps<"/platform">) {
  // Layouts persist across client navigation, so every platform PAGE also
  // calls requirePlatform. This check covers the shell itself.
  const ctx = await requirePlatform("/platform");
  return (
    <AppShell nav={PLATFORM_NAV} areaLabel="Platform administration" contextLabel="KRAVEN platform" roleLabel={"Platform admin"} userLabel={ctx.email ?? ctx.fullName} canSwitchBranch={ctx.usableMemberships.length > 0}>
      {children}
    </AppShell>
  );
}
