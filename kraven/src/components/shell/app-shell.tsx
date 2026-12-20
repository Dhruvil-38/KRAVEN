import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { signOut } from "@/app/(auth)/login/actions";
import { SidebarNav } from "./sidebar-nav";
import { MobileNav } from "./mobile-nav";
import type { NavGroup } from "./nav";

type Props = {
  nav: NavGroup[];
  areaLabel: string;
  contextLabel?: ReactNode;
  userLabel: string;
  /** Who you are signed in as here: Platform admin, Owner, Cashier or Inventory Captain. */
  roleLabel: string;
  canSwitchBranch?: boolean;
  children: ReactNode;
};

/** Desktop: persistent sidebar + compact top bar. Tablet/mobile: drawer. */
export function AppShell({ nav, areaLabel, contextLabel, userLabel, roleLabel, canSwitchBranch, children }: Props) {
  return (
    <div className="flex min-h-dvh flex-1">
      <aside className="hidden w-60 shrink-0 border-r border-line bg-surface lg:block">
        <div className="sticky top-0 flex h-dvh flex-col">
          <div className="flex h-14 items-center border-b border-line px-4">
            <Link href="/app" aria-label="KRAVEN workspace"><Wordmark /></Link>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-4">
            <SidebarNav groups={nav} />
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur">
          <MobileNav groups={nav} />
          <span className="lg:hidden"><Wordmark /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{contextLabel}</p>
            <p className="truncate text-xs text-ink-muted">{areaLabel}</p>
          </div>
          <span className="shrink-0 rounded-full bg-accent-500 px-2.5 py-1 text-xs font-semibold text-white" title={`Signed in as ${roleLabel}`}>
            {roleLabel}
          </span>
          {canSwitchBranch && (
            <Link href="/select-branch" className="hidden rounded-md border border-line px-2.5 py-1 text-xs text-ink-muted hover:bg-canvas sm:inline-block">
              Switch branch
            </Link>
          )}
          <details className="relative">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-2 py-1 text-sm text-ink-muted hover:bg-canvas">
              <span className="flex size-7 items-center justify-center rounded-full bg-brand-700 text-xs font-semibold text-white" aria-hidden>
                {userLabel.slice(0, 1).toUpperCase()}
              </span>
              <span className="sr-only">Account menu</span>
            </summary>
            <div className="kv-enter absolute right-0 mt-1 w-56 rounded-md border border-line bg-surface p-1 shadow-lg">
              <div className="px-3 py-2 text-xs">
                <p className="truncate text-ink-muted">{userLabel}</p>
                <p className="font-medium text-ink">Signed in as {roleLabel}</p>
              </div>
              <Link href="/select-branch" className="block rounded px-3 py-2 text-sm hover:bg-canvas">Switch branch</Link>
              <Link href="/mfa?next=/app" className="block rounded px-3 py-2 text-sm hover:bg-canvas">Two-step verification</Link>
              <form action={signOut}>
                <button type="submit" className="block w-full rounded px-3 py-2 text-left text-sm text-danger-700 hover:bg-danger-50">Sign out</button>
              </form>
            </div>
          </details>
        </header>
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}

/** A clear "not built yet" panel, used instead of fake functionality. */
export function ComingInPhase({ phase, title, children }: { phase: number; title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line-strong bg-surface px-5 py-8 text-center">
      <p className="text-xs font-semibold uppercase tracking-wider text-accent-600">Build phase {phase}</p>
      <h2 className="mt-1 text-base font-semibold text-ink">{title}</h2>
      {children && <p className="mx-auto mt-1 max-w-lg text-sm text-ink-muted">{children}</p>}
    </div>
  );
}
