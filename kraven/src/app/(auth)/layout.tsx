import { MinimalHeader } from "@/components/shell/minimal-header";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <MinimalHeader section="Staff access" />
      <main id="main" className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center">
        <div className="w-full max-w-sm">
          <div className="kv-enter rounded-lg border border-line bg-surface p-6 shadow-sm">{children}</div>
          <p className="mt-6 text-center text-xs text-ink-faint">KRAVEN staff access · A DV Finance Initiative</p>
        </div>
      </main>
    </>
  );
}
