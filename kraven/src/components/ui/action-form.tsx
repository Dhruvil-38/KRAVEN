"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Alert } from "./misc";
import type { AnyActionResult } from "@/lib/action-result";

type FieldErrors = Record<string, string> | undefined;

/**
 * A form wired to a Server Action. It shows the server's real success or
 * error message, never a fake toast. Children may be a render function that
 * receives field errors for inline display.
 */
export function ActionForm<T extends AnyActionResult>({
  action, children, className, resetOnSuccess = false, successExtra,
}: {
  action: (prev: T | null, formData: FormData) => Promise<T>;
  children: ReactNode | ((fieldErrors: FieldErrors) => ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
  successExtra?: (state: T) => ReactNode;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  return (
    <form ref={ref} action={formAction} className={className}>
      {typeof children === "function" ? children(fieldErrors) : children}
      {state && (
        <div className="mt-3">
          {state.ok ? (
            <Alert tone="ok">
              {state.message ?? "Saved."}
              {successExtra?.(state)}
            </Alert>
          ) : (
            <Alert>{state.error}</Alert>
          )}
        </div>
      )}
    </form>
  );
}
