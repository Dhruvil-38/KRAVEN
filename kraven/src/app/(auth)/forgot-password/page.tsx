"use client";

import { useActionState } from "react";
import { requestPasswordReset } from "./actions";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/misc";
import { BackLink } from "@/components/ui/back-link";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(requestPasswordReset, null);
  return (
    <>
      <BackLink href="/login">Back to sign in</BackLink>
      <h1 className="text-lg font-semibold">Reset your password</h1>
      <p className="mb-5 mt-1 text-sm text-ink-muted">We will email you a secure reset link.</p>
      {state?.ok ? (
        <Alert tone="ok" title="Check your email">{state.message}</Alert>
      ) : (
        <form action={action} className="space-y-4">
          <TextField label="Email" name="email" type="email" autoComplete="username" required />
          {state && !state.ok && <Alert>{state.error}</Alert>}
          <SubmitButton className="w-full" pendingLabel="Sending…">Send reset link</SubmitButton>
        </form>
      )}
    </>
  );
}
