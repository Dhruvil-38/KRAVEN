import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="flex flex-1 items-center justify-center px-4 py-16 text-center">
      <div>
        <p className="text-sm font-medium text-accent-600">404</p>
        <h1 className="mt-1 text-xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-ink-muted">The page does not exist, or your account cannot open it.</p>
        <Link href="/app" className={buttonClass("primary", "md", "mt-6")}>Go to my workspace</Link>
      </div>
    </main>
  );
}
