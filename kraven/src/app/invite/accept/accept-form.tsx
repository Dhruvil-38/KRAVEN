"use client";

import { useActionState } from "react";
import { acceptInvitation } from "./actions";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/misc";

export function AcceptForm({ token, isNewAccount }: { token: string; isNewAccount: boolean }) {
  const [state, action] = useActionState(acceptInvitation, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="setPassword" value={isNewAccount ? "yes" : "no"} />
      {isNewAccount && (
        <>
          <TextField label="Create a password" name="password" type="password" autoComplete="new-password" minLength={10} required
            hint="At least 10 characters, with upper- and lowercase letters and a digit." />
          <TextField label="Confirm password" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
        </>
      )}
      {state && !state.ok && <Alert>{state.error}</Alert>}
      <SubmitButton className="w-full" pendingLabel="Joining…">Accept invitation</SubmitButton>
    </form>
  );
}
