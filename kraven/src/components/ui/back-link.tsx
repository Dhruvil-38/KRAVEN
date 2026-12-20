import Link from "next/link";

/** Small "← Back to …" link shown above a page heading. */
export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="mb-3 inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
      <span aria-hidden>←</span> {children}
    </Link>
  );
}
