"use client";

import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { BranchProfileFields } from "./profile-fields";
import { updateBranchProfile } from "../actions";

type Branch = Parameters<typeof BranchProfileFields>[0]["v"] & { id: string };

export function BranchProfileForm({ branch }: { branch: Branch }) {
  return (
    <ActionForm action={updateBranchProfile} className="space-y-4 p-4 sm:p-5">
      {(fe) => (
        <>
          <input type="hidden" name="branchId" value={branch.id} />
          <BranchProfileFields v={branch} fe={fe} />
          <SubmitButton pendingLabel="Saving…">Save details</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
