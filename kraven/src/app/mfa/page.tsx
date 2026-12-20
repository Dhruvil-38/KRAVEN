import type { Metadata } from "next";
import { MinimalHeader } from "@/components/shell/minimal-header";
import { HeaderSignOut } from "@/components/shell/header-sign-out";
import { requireUser } from "@/lib/authz/guards";
import { safeRedirectPath } from "@/lib/auth/redirects";
import { MfaFlow } from "./mfa-flow";

export const metadata: Metadata = { title: "Two-step verification", robots: { index: false } };

export default async function MfaPage({ searchParams }: PageProps<"/mfa">) {
  const { next } = await searchParams;
  const target = safeRedirectPath(typeof next === "string" ? next : undefined);
  await requireUser(`/mfa?next=${encodeURIComponent(target)}`);
  return (
    <>
      <MinimalHeader section="Two-step verification" actions={<HeaderSignOut />} />
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="kv-enter rounded-lg border border-line bg-surface p-6 shadow-sm">
          <MfaFlow next={target} />
        </div>
      </div>
    </main>
    </>
  );
}
