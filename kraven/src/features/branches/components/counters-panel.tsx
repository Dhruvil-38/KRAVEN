"use client";

import { ActionForm } from "@/components/ui/action-form";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { EmptyState, StatusChip, TableWrap, td, th } from "@/components/ui/misc";
import { addCounter, setCounterStatus } from "../actions";

type Counter = { id: string; code: string; name: string; status: string };

export function CountersPanel({ branchId, counters, canEdit }: { branchId: string; counters: Counter[]; canEdit: boolean }) {
  return (
    <div>
      {counters.length === 0 ? (
        <EmptyState title="No counters yet">Add the billing counters this branch uses.</EmptyState>
      ) : (
        <TableWrap label="Billing counters">
          <thead>
            <tr><th className={th}>Code</th><th className={th}>Name</th><th className={th}>Status</th>{canEdit && <th className={th}><span className="sr-only">Actions</span></th>}</tr>
          </thead>
          <tbody>
            {counters.map((c) => (
              <tr key={c.id}>
                <td className={`${td} font-mono text-xs`}>{c.code}</td>
                <td className={td}>{c.name}</td>
                <td className={td}><StatusChip status={c.status} /></td>
                {canEdit && (
                  <td className={`${td} text-right`}>
                    <ConfirmDialog
                      triggerLabel={c.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
                      title={c.status === "ACTIVE" ? `Deactivate counter ${c.code}?` : `Reactivate counter ${c.code}?`}
                      description={c.status === "ACTIVE"
                        ? "Cashiers will not be able to open new cash sessions on this counter. Past bills and sessions are kept."
                        : "Cashiers will be able to use this counter again."}
                      confirmLabel={c.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
                      confirmVariant={c.status === "ACTIVE" ? "danger" : "primary"}
                      action={setCounterStatus}
                      hidden={{ counterId: c.id, branchId, status: c.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" }}
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      {canEdit && (
        <ActionForm action={addCounter} resetOnSuccess className="border-t border-line p-4 sm:p-5">
          <input type="hidden" name="branchId" value={branchId} />
          <div className="grid items-end gap-3 sm:grid-cols-[8rem_1fr_auto]">
            <TextField label="Code" name="code" required maxLength={10} placeholder="C3" />
            <TextField label="Name" name="name" required maxLength={60} placeholder="Counter 3" />
            <SubmitButton pendingLabel="Adding…">Add counter</SubmitButton>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
