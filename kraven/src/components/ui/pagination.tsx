import Link from "next/link";
import { buttonClass } from "./button";

/** URL-based pagination that keeps the current filters. */
export function Pagination({ page, total, pageSize, basePath, params }: {
  page: number; total: number; pageSize: number; basePath: string; params: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const s = sp.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm text-ink-muted">
      <span>{from}–{to} of {total}</span>
      <div className="flex gap-2">
        {page > 1 ? <Link className={buttonClass("secondary", "sm")} href={href(page - 1)}>Previous</Link>
          : <span className={buttonClass("secondary", "sm", "pointer-events-none opacity-50")} aria-disabled>Previous</span>}
        {page < pages ? <Link className={buttonClass("secondary", "sm")} href={href(page + 1)}>Next</Link>
          : <span className={buttonClass("secondary", "sm", "pointer-events-none opacity-50")} aria-disabled>Next</span>}
      </div>
    </nav>
  );
}
