import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand";

/**
 * Header for sign-in, password, verification and invitation pages: shows
 * where you are and always offers a way back to the website.
 */
export function MinimalHeader({ section, actions }: { section: string; actions?: ReactNode }) {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <Logo />
          <span className="hidden h-6 w-px bg-line sm:block" aria-hidden />
          <p className="truncate text-sm font-medium text-ink" aria-current="page">{section}</p>
        </div>
        <nav aria-label="Leave this page" className="flex shrink-0 items-center gap-3 text-sm">
          {actions}
          <Link href="/" className="text-ink-muted hover:text-brand-700">← Back to website</Link>
        </nav>
      </div>
    </header>
  );
}
