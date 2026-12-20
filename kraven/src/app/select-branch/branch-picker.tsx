"use client";

import { useActionState } from "react";
import { selectBranch } from "./actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/misc";

type Option = { branchId: string; name: string; code: string; roleLabel: string };

export function BranchPicker({ options, next }: { options: Option[]; next?: string }) {
  const [state, action] = useActionState(selectBranch, null);
  return (
    <div className="space-y-3">
      {state && !state.ok && <Alert>{state.error}</Alert>}
      <ul className="space-y-2">
        {options.map((o) => (
          <li key={o.branchId}>
            <form action={action}>
              <input type="hidden" name="branchId" value={o.branchId} />
              <input type="hidden" name="next" value={next ?? ""} />
              <SubmitButton variant="secondary" className="h-auto w-full justify-between py-3 text-left" pendingLabel="Opening…">
                <span>
                  <span className="block font-medium text-ink">{o.name}</span>
                  <span className="block text-xs text-ink-muted">{o.code} · {o.roleLabel}</span>
                </span>
                <span aria-hidden>→</span>
              </SubmitButton>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
