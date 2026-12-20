import type { Metadata } from "next";
import { MinimalHeader } from "@/components/shell/minimal-header";
import { HeaderSignOut } from "@/components/shell/header-sign-out";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Access denied", robots: { index: false } };

const REASONS: Record<string, string> = {
  account: "Your account is disabled. Contact your branch Owner.",
  "no-branch": "You don't have access to an active branch yet.",
};

/**
 * Generic denial page. It never says whether the requested record or page
 * exists, only that this account cannot open it.
 */
export default async function DeniedPage({ searchParams }: PageProps<"/denied">) {
  const { reason } = await searchParams;
  const message = (typeof reason === "string" && REASONS[reason]) || "Your account does not have access to that page.";
  return (
    <>
      <MinimalHeader section="Access denied" actions={<HeaderSignOut />} />
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm text-center">
        <h1 className="text-lg font-semibold">Access denied</h1>
        <p className="mt-2 text-sm text-ink-muted">{message}</p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/app" className={buttonClass("primary")}>Go to my workspace</Link>
          <Link href="/" className={buttonClass("secondary")}>Home</Link>
        </div>
      </div>
    </main>
    </>
  );
}
