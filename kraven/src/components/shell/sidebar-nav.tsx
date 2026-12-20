"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import type { NavGroup } from "./nav";

export function SidebarNav({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  // The most specific matching item is the active one.
  const all = groups.flatMap((g) => g.items).filter((i) => !i.phase);
  const active = all
    .filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav aria-label="Workspace" className="space-y-5 text-sm">
      {groups.map((g, gi) => (
        <div key={g.title ?? gi}>
          {g.title && <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-ink-faint">{g.title}</p>}
          <ul className="space-y-0.5">
            {g.items.map((item) =>
              item.phase ? (
                <li key={item.href}>
                  <span
                    aria-disabled="true"
                    title={`Not available yet: arrives in build phase ${item.phase}`}
                    className="flex cursor-not-allowed items-center justify-between rounded-md px-2 py-1.5 text-ink-faint"
                  >
                    {item.label}
                    <span className="rounded border border-line px-1 text-[10px] font-medium">P{item.phase}</span>
                  </span>
                </li>
              ) : (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active === item.href ? "page" : undefined}
                    className={cn(
                      "block rounded-md px-2 py-1.5 transition-colors duration-150",
                      active === item.href ? "bg-brand-50 font-medium text-brand-700" : "text-ink-muted hover:bg-canvas hover:text-ink",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              ),
            )}
          </ul>
        </div>
      ))}
    </nav>
  );
}
