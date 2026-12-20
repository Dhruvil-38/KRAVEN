"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Button } from "./button";
import { SubmitButton } from "./submit-button";
import { TextAreaField } from "./field";
import { Alert } from "./misc";
import type { ActionResult } from "@/lib/action-result";

type Props = {
  triggerLabel: string;
  triggerVariant?: "primary" | "secondary" | "danger" | "ghost";
  title: string;
  /** The consequence, in plain words (interaction contract). */
  description: ReactNode;
  confirmLabel: string;
  confirmVariant?: "primary" | "danger";
  action: (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;
  hidden: Record<string, string>;
  reason?: "required" | "optional" | "none";
};

/**
 * A confirmation dialog for destructive or significant actions: it explains the
 * consequence, asks for a reason when needed, runs a real Server Action and
 * shows the server's answer. It closes only after the server confirms success.
 */
export function ConfirmDialog({
  triggerLabel, triggerVariant = "secondary", title, description, confirmLabel,
  confirmVariant = "primary", action, hidden, reason = "none",
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction] = useActionState(action, null);

  useEffect(() => {
    if (state?.ok) ref.current?.close();
  }, [state]);

  return (
    <>
      <Button variant={triggerVariant} size="sm" onClick={() => ref.current?.showModal()}>
        {triggerLabel}
      </Button>
      <dialog
        ref={ref}
        className="m-auto w-[min(92vw,28rem)] rounded-lg border border-line bg-surface p-0 text-ink shadow-xl"
        aria-labelledby={`${title}-title`}
      >
        <form action={formAction} className="space-y-4 p-5">
          <h2 id={`${title}-title`} className="text-base font-semibold">{title}</h2>
          <div className="text-sm text-ink-muted">{description}</div>
          {Object.entries(hidden).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          {reason !== "none" && (
            <TextAreaField
              label="Reason"
              name="reason"
              required={reason === "required"}
              minLength={reason === "required" ? 3 : undefined}
              maxLength={500}
              hint="Saved in the activity log."
            />
          )}
          {state && !state.ok && <Alert>{state.error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => ref.current?.close()}>Cancel</Button>
            <SubmitButton variant={confirmVariant}>{confirmLabel}</SubmitButton>
          </div>
        </form>
      </dialog>
    </>
  );
}
