"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { SidebarNav } from "./sidebar-nav";
import type { NavGroup } from "./nav";

/** Drawer navigation for tablet and mobile (a native <dialog>: focus-trapped and closes on Esc). */
export function MobileNav({ groups }: { groups: NavGroup[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    ref.current?.close();
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        className="inline-flex size-9 items-center justify-center rounded-md border border-line text-ink lg:hidden"
        aria-label="Open navigation"
        aria-expanded={open}
        onClick={() => {
          ref.current?.showModal();
          setOpen(true);
        }}
      >
        <svg viewBox="0 0 20 20" className="size-5" aria-hidden><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        className="m-0 h-full max-h-none w-72 max-w-[85vw] border-r border-line bg-surface p-4 text-ink"
      >
        <div className="mb-4 flex justify-end">
          <button type="button" className="rounded-md px-2 py-1 text-sm text-ink-muted hover:bg-canvas" onClick={() => ref.current?.close()}>
            Close
          </button>
        </div>
        <SidebarNav groups={groups} onNavigate={() => ref.current?.close()} />
      </dialog>
    </>
  );
}
