"use client";

import { useActionState } from "react";
import { createAccountAndAccept } from "./actions";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/misc";

export function CreateAccountForm({ token }: { token: string }) {
  const [state, action] = useActionState(createAccountAndAccept, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <TextField label="Your full name" name="fullName" required minLength={2} maxLength={120} autoComplete="name" />
      <TextField label="Create a password" name="password" type="password" autoComplete="new-password" minLength={10} required
        hint="At least 10 characters, with upper- and lowercase letters and a digit." />
      <TextField label="Confirm password" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      {state && !state.ok && <Alert>{state.error}</Alert>}
      <SubmitButton className="w-full" pendingLabel="Creating your account…">Create account and join</SubmitButton>
    </form>
  );
}
