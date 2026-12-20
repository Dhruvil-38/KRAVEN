import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";

/** KRAVEN logo (from the owner-supplied artwork). */
export function Logo({ className, href = "/", size = "md" }: { className?: string; href?: string; size?: "md" | "lg" }) {
  const img = size === "lg" ? "h-20 w-auto" : "h-12 w-auto";
  return (
    <Link
      href={href}
      // The artwork has a white background, so it sits on a white tile on grey pages.
      className={cn("inline-flex items-center rounded-lg bg-white", size === "lg" && "px-3 py-1 shadow-sm ring-1 ring-line", className)}
      aria-label="KRAVEN home"
    >
      <Image src="/brand/kraven-logo.png" alt="KRAVEN" width={1672} height={941} priority className={img} sizes={size === "lg" ? "160px" : "96px"} />
    </Link>
  );
}

/** Compact text wordmark for dense app chrome. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-semibold tracking-[0.18em] text-brand-700", className)}>
      KR<span className="text-accent-500">A</span>VEN
    </span>
  );
}
