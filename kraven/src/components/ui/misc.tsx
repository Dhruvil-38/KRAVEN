import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-lg border border-line bg-surface", className)}>{children}</section>;
}

export function CardHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
      <div>
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-medium uppercase tracking-wide text-ink-muted">{eyebrow}</div>}
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

type Tone = "neutral" | "ok" | "warn" | "danger" | "brand";
const TONES: Record<Tone, string> = {
  neutral: "bg-canvas text-ink-muted border-line",
  ok: "bg-ok-50 text-ok-700 border-ok-50",
  warn: "bg-warn-50 text-warn-700 border-warn-50",
  danger: "bg-danger-50 text-danger-700 border-danger-50",
  brand: "bg-brand-50 text-brand-700 border-brand-100",
};

export function Chip({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium", TONES[tone])}>
      {children}
    </span>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  ACTIVE: "ok", DRAFT: "neutral", SUSPENDED: "warn", ARCHIVED: "neutral", REVOKED: "danger",
  INACTIVE: "neutral", PENDING: "brand", EXPIRED: "neutral", ACCEPTED: "ok", DISABLED: "danger",
  APPROVED: "ok", REJECTED: "danger",
};
export function StatusChip({ status }: { status: string }) {
  const label = status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " ");
  return <Chip tone={STATUS_TONE[status] ?? "neutral"}>{label}</Chip>;
}

export function Alert({ tone = "danger", title, children }: { tone?: "danger" | "ok" | "warn" | "info"; title?: string; children?: ReactNode }) {
  const styles = {
    danger: "border-danger-600/30 bg-danger-50 text-danger-700",
    ok: "border-ok-700/20 bg-ok-50 text-ok-700",
    warn: "border-warn-700/20 bg-warn-50 text-warn-700",
    info: "border-brand-200 bg-brand-50 text-brand-800",
  }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("kv-enter rounded-md border px-3 py-2.5 text-sm", styles)}>
      {title && <p className="font-medium">{title}</p>}
      {children && <div className={title ? "mt-0.5" : undefined}>{children}</div>}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="text-sm font-medium text-ink">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-sm text-ink-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** A responsive table wrapper: scrolls horizontally on narrow screens, never the page. */
export function TableWrap({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
      <table className="w-full min-w-[640px] border-collapse text-sm">{children}</table>
    </div>
  );
}
export const th = "border-b border-line bg-canvas px-4 py-2 text-left text-xs font-medium uppercase tracking-wide text-ink-muted";
export const td = "border-b border-line px-4 py-2.5 align-middle";

export function DescriptionList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 p-4 sm:grid-cols-2 sm:p-5">
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-xs text-ink-muted">{i.label}</dt>
          <dd className="mt-0.5 text-sm text-ink break-words">{i.value ?? <span className="text-ink-faint">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
