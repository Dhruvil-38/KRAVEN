import Link from "next/link";
import { Logo } from "@/components/brand";
import { buttonClass } from "@/components/ui/button";

const NAV = [
  { href: "/about", label: "About" },
  { href: "/stores", label: "Stores" },
  { href: "/business", label: "Business accounts" },
  { href: "/contact", label: "Contact" },
  { href: "/open-a-store", label: "Open a store" },
];

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-6 text-sm text-ink-muted md:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="hover:text-brand-700">{n.label}</Link>
            ))}
          </nav>
          <Link href="/login" className={buttonClass("secondary", "sm")}>Sign in</Link>
        </div>
        <nav aria-label="Main (mobile)" className="flex gap-4 overflow-x-auto border-t border-line px-4 py-2 text-sm text-ink-muted md:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="shrink-0 hover:text-brand-700">{n.label}</Link>
          ))}
        </nav>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} KRAVEN · A DV Finance Initiative</p>
          <p className="tracking-wide">Retail · Wholesale · Convenience</p>
        </div>
      </footer>
    </>
  );
}
