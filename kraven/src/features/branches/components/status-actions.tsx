"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { setBranchStatus } from "../actions";

export function BranchStatusActions({ branchId, status, name, hasOwner }: { branchId: string; status: string; name: string; hasOwner: boolean }) {
  if (status === "ARCHIVED") return null;
  return (
    <div className="flex flex-wrap gap-2">
      {(status === "DRAFT" || status === "SUSPENDED") && (
        <ConfirmDialog
          triggerLabel="Activate"
          triggerVariant="primary"
          title={`Activate ${name}?`}
          description={
            <>
              Active members can start using the branch immediately.
              {!hasOwner && <strong className="mt-2 block text-warn-700">This branch has no active Owner yet. You can still activate it, but nobody will be able to run it until an Owner accepts an invitation.</strong>}
            </>
          }
          confirmLabel="Activate branch"
          action={setBranchStatus}
          hidden={{ branchId, status: "ACTIVE" }}
        />
      )}
      {status === "ACTIVE" && (
        <ConfirmDialog
          triggerLabel="Suspend"
          triggerVariant="danger"
          title={`Suspend ${name}?`}
          description="Everyone in this branch loses access on their next action: billing, stock and reports stop. No data is deleted, and you can reactivate later."
          confirmLabel="Suspend branch"
          confirmVariant="danger"
          reason="required"
          action={setBranchStatus}
          hidden={{ branchId, status: "SUSPENDED" }}
        />
      )}
      <ConfirmDialog
        triggerLabel="Archive"
        triggerVariant="ghost"
        title={`Archive ${name}?`}
        description="Archiving is permanent. The branch is closed for good and cannot be reactivated. All financial history is kept for records."
        confirmLabel="Archive permanently"
        confirmVariant="danger"
        reason="required"
        action={setBranchStatus}
        hidden={{ branchId, status: "ARCHIVED" }}
      />
    </div>
  );
}
