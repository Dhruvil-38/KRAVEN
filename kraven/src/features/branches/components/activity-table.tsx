import { EmptyState, TableWrap, td, th } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/format";

type Row = { id: number; action: string; entity_type: string; actor: string; created_at: string; details: Record<string, unknown> };

function summarize(details: Record<string, unknown>): string {
  const keys = ["reason", "to", "role", "code", "email"];
  return keys.filter((k) => details?.[k] != null && details[k] !== "").map((k) => `${k}: ${String(details[k])}`).join(" · ");
}

export function ActivityTable({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return <EmptyState title="No activity recorded yet" />;
  return (
    <TableWrap label="Activity log">
      <thead>
        <tr><th className={th}>When</th><th className={th}>Who</th><th className={th}>Action</th><th className={th}>Details</th></tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className={`${td} whitespace-nowrap text-xs text-ink-muted`}>{formatDateTime(r.created_at)}</td>
            <td className={td}>{r.actor}</td>
            <td className={`${td} font-mono text-xs`}>{r.action}</td>
            <td className={`${td} text-xs text-ink-muted`}>{summarize(r.details)}</td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}
