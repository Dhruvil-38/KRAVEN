"use client";

import { useActionState } from "react";
import { updatePassword } from "./actions";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/misc";
import { BackLink } from "@/components/ui/back-link";

export default function ResetPasswordPage() {
  const [state, action] = useActionState(updatePassword, null);
  return (
    <>
      <BackLink href="/login">Back to sign in</BackLink>
      <h1 className="text-lg font-semibold">Choose a new password</h1>
      <p className="mb-5 mt-1 text-sm text-ink-muted">At least 10 characters, with upper- and lowercase letters and a digit.</p>
      <form action={action} className="space-y-4">
        <TextField label="New password" name="password" type="password" autoComplete="new-password" minLength={10} required />
        <TextField label="Confirm password" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
        {state && !state.ok && <Alert>{state.error}</Alert>}
        <SubmitButton className="w-full" pendingLabel="Saving…">Save password</SubmitButton>
      </form>
    </>
  );
}
